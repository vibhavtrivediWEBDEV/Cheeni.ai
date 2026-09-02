const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

if (process.platform !== 'darwin') {
  console.log('Skipping macOS native runtime verification on this platform');
  process.exit(0);
}

const root = path.join(__dirname, '..');
const executables = [
  path.join(root, 'native-audio', 'system_audio_capture'),
  path.join(root, 'native-ocr', 'vision_ocr'),
  path.join(root, 'native-whisper', 'whisper-cli')
];

for (const executable of executables) {
  fs.accessSync(executable, fs.constants.X_OK);
  const result = spawnSync('lipo', ['-archs', executable], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || `Unable to inspect ${executable}`);
  const architectures = new Set(result.stdout.trim().split(/\s+/));
  if (!architectures.has('arm64') || !architectures.has('x86_64')) {
    throw new Error(`${path.relative(root, executable)} is not universal: ${result.stdout.trim()}`);
  }
}

const model = path.join(root, 'native-whisper', 'ggml-tiny.bin');
const modelSize = fs.statSync(model).size;
if (modelSize < 70 * 1024 * 1024) {
  throw new Error(`Bundled Whisper model is missing or truncated (${modelSize} bytes)`);
}

console.log('Universal OCR, audio, and Whisper runtimes verified');