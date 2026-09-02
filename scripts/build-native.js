const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

if (process.platform !== 'darwin') {
  console.log('Skipping macOS system-audio helper build on this platform');
  process.exit(0);
}

const scripts = [
  path.join(__dirname, '..', 'native-audio', 'build.sh'),
  path.join(__dirname, '..', 'native-ocr', 'build.sh')
];

for (const script of scripts) {
  const result = spawnSync('/bin/bash', [script], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const whisperRuntime = path.join(__dirname, '..', 'native-whisper', 'whisper-cli');
const whisperModel = path.join(__dirname, '..', 'native-whisper', 'ggml-tiny.bin');
if (!fs.existsSync(whisperRuntime) || !fs.existsSync(whisperModel)) {
  const script = path.join(__dirname, 'build-whisper-runtime.sh');
  const result = spawnSync('/bin/bash', [script], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}