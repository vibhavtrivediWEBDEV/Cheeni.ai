const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const packageJson = require(path.join(root, 'package.json'));
const mainSource = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const preloadSource = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
const systemAudioSource = fs.readFileSync(path.join(root, 'system-audio-capture.js'), 'utf8');
const windowsNodeSource = fs.readFileSync(path.join(root, 'src', 'platform', 'windowsNode.js'), 'utf8');
const windowsAudioProviderSource = fs.readFileSync(path.join(root, 'src', 'audio', 'windowsAudioProvider.js'), 'utf8');
const windowsOcrSource = fs.readFileSync(path.join(root, 'native-ocr', 'windows_ocr.ps1'), 'utf8');
const onboardingSource = fs.readFileSync(path.join(root, 'public', 'onboarding.html'), 'utf8');
const overlaySource = fs.readFileSync(path.join(root, 'public', 'index-stt-only.html'), 'utf8');

const sharedFiles = packageJson.build.files;
const macFiles = packageJson.build.mac.files;
const windowsExtraResources = packageJson.build.win.extraResources;
const windowsTargets = packageJson.build.win.target;
const macNativeAssets = [
  'native-audio/system_audio_capture',
  'native-ocr/vision_ocr',
  'native-whisper/whisper-cli',
  'native-whisper/ggml-tiny.bin'
];

for (const asset of macNativeAssets) {
  if (sharedFiles.includes(asset)) {
    throw new Error(`macOS native asset is shared with Windows packaging: ${asset}`);
  }
  if (!macFiles.includes(asset)) {
    throw new Error(`macOS package is missing native asset: ${asset}`);
  }
}

for (const target of ['nsis', 'portable']) {
  if (!windowsTargets.some(entry => entry.target === target && entry.arch.includes('x64'))) {
    throw new Error(`Windows x64 target is missing: ${target}`);
  }
}

for (const destination of ['native-whisper/ggml-tiny.bin', 'native-whisper-win', 'native-ocr/windows_ocr.ps1']) {
  if (!windowsExtraResources.some(resource => resource.to === destination)) {
    throw new Error(`Windows package is missing stable external resource: ${destination}`);
  }
}
for (const duplicate of ['native-whisper-win/**/*', 'native-ocr/windows_ocr.ps1']) {
  if (packageJson.build.asarUnpack.includes(duplicate)) {
    throw new Error(`Windows external resource must not be duplicated in ASAR: ${duplicate}`);
  }
}
if (packageJson.scripts['prebuild:win'] !== 'node scripts/prepare-windows-whisper.js') {
  throw new Error('Windows build does not prepare its pinned Whisper runtime');
}

if (!mainSource.includes("getBundledPath('native-ocr', process.platform === 'win32' ? 'windows_ocr.ps1' : 'vision_ocr')") ||
    !mainSource.includes("['darwin', 'win32'].includes(process.platform)")) {
  throw new Error('Main process does not select the packaged Windows OCR adapter');
}
for (const expected of ['Windows.Media.Ocr.OcrEngine', 'TryCreateFromUserProfileLanguages()', '$CheckOnly', "'ocr-language-missing'", '$file.OpenReadAsync()', 'RecognizeAsync($bitmap)', 'ConvertTo-Json -Compress']) {
  if (!windowsOcrSource.includes(expected)) throw new Error(`Windows OCR adapter contract is missing: ${expected}`);
}
if (windowsOcrSource.includes('$file.OpenAsync(')) {
  throw new Error('Windows OCR stream type does not match the WinRT OpenAsync result');
}

for (const source of [onboardingSource, overlaySource]) {
  if (!source.includes("getPlatform()") || !source.includes("platform === 'win32'")) {
    throw new Error('Windows UI capability handling is missing');
  }
}

if (!onboardingSource.includes('Microphone, system-audio transcription, and screenshot OCR are available offline') ||
    onboardingSource.includes("markCapabilityUnavailable('screen'") ||
    onboardingSource.includes("markCapabilityUnavailable('mic'")) {
  throw new Error('Windows onboarding does not advertise its supported offline capabilities');
}

for (const expected of [
  "types: ['screen']",
  "candidate.id.startsWith('screen:')"
]) {
  if (!windowsNodeSource.includes(expected)) throw new Error(`WindowsNode system-audio restriction is missing: ${expected}`);
}

for (const expected of ['electron-loopback', 'captureMode: \'renderer\'', 'sourceId: source.id']) {
  if (!windowsAudioProviderSource.includes(expected)) throw new Error(`Windows audio provider contract is missing: ${expected}`);
}

for (const expected of [
  'navigator.mediaDevices.getDisplayMedia({',
  'audio: true',
  'video: true',
  "audioTracks[0].readyState !== 'live'",
  'Math.sqrt(sumOfSquares / sampleCount)',
  'no playback signal was detected',
  'new AudioContext({ sampleRate: 16000 })',
  'encodeMonoWav(windowsSystemAudioChunks',
  'encodeMicrophoneWav(chunks, context?.sampleRate || 48000)',
  'window.overlayAPI.transcribeAudio(recording, state.selectedLanguage)',
  'windowsSystemAudioStream?.getTracks().forEach(track => track.stop())',
  "elements.btnMic.disabled = false",
  "elements.btnScreenshot.disabled = false"
]) {
  if (!overlaySource.includes(expected)) throw new Error(`Windows renderer capture contract is missing: ${expected}`);
}

if (!mainSource.includes('desktopCapturer })') || !mainSource.includes('platformNode.getSystemAudioSource()')) {
  throw new Error('Main process does not inject trusted Windows system-audio source selection');
}
for (const expected of [
  "process.platform === 'win32'",
  'setDisplayMediaRequestHandler',
  "audio: 'loopback'",
  'useSystemPicker: false',
  'isAllowedRendererUrl(request.frame.url)'
]) {
  if (!mainSource.includes(expected)) throw new Error(`Windows display-media handler contract is missing: ${expected}`);
}
for (const expected of [
  "ipcMain.handle('check-windows-ocr-readiness'",
  "error.name === 'NotAllowedError' ? 'denied' : 'error'",
  "microphone: 'ms-settings:privacy-microphone'",
  "language: 'ms-settings:regionlanguage'",
  "if (process.platform !== 'win32') return"
]) {
  if (!mainSource.includes(expected)) throw new Error(`Windows readiness or recovery contract is missing: ${expected}`);
}
for (const expected of ['checkWindowsOcrReadiness', 'openWindowsSettings']) {
  if (!preloadSource.includes(expected)) throw new Error(`Windows readiness preload contract is missing: ${expected}`);
}
if (!systemAudioSource.includes("handle('system-audio:start'") || !preloadSource.includes("ipcRenderer.invoke('system-audio:start'")) {
  throw new Error('Windows system-audio IPC bridge is incomplete');
}
if (!mainSource.includes("getBundledPath('native-whisper-win', 'whisper-cli.exe')") || !mainSource.includes("['darwin', 'win32'].includes(process.platform)")) {
  throw new Error('Windows system-audio transcription runtime is not configured');
}
for (const expected of [
  "getWindowsMediaStream({ audio: true }, 'Microphone')",
  "track.readyState !== 'live' || track.muted",
  "windowsCapabilityError('denied'",
  "windowsCapabilityError('no-device'",
  "windowsCapabilityError('device-busy'",
  "windowsCapabilityError('no-audio-track'",
  "windowsCapabilityError('silent'",
  'windowsAudioHasSignal(stream)',
  'Promise.race([request, timeout])',
  'if (activeCapabilityType)',
  'setCapabilityControlsBusy(true)',
  "if (operation.status === 'completed') return await verifyAndMarkCapability(type)",
  "if (window.overlayAPI.getPlatform() === 'win32') await verifyWindowsCapability(type)",
  'window.overlayAPI.checkScreenPermission()',
  'window.overlayAPI.checkWindowsOcrReadiness()',
  "error.code === 'ocr-language-missing'",
  "getWindowsDisplayStream('System audio')"
]) {
  if (!onboardingSource.includes(expected)) throw new Error(`Windows onboarding probe is missing: ${expected}`);
}
if (!onboardingSource.includes('function markCapabilityUnavailable(type, description) {\n            permissionsGranted[type] = false;')) {
  throw new Error('Unavailable onboarding capabilities must remain blocking');
}
if (!mainSource.includes('setPermissionCheckHandler') || !mainSource.includes("type === 'audio' || type === 'video'")) {
  throw new Error('Trusted Windows media permission handling is incomplete');
}

if (process.platform === 'win32') {
  const fixturePath = path.join(os.tmpdir(), `smartyai-ocr-contract-${process.pid}.png`);
  const escapedFixturePath = fixturePath.replaceAll("'", "''");
  const createFixture = spawnSync('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `Add-Type -AssemblyName System.Drawing; $bitmap = [System.Drawing.Bitmap]::new(1200, 240); $graphics = [System.Drawing.Graphics]::FromImage($bitmap); $font = [System.Drawing.Font]::new('Arial', 64, [System.Drawing.FontStyle]::Bold); try { $graphics.Clear([System.Drawing.Color]::White); $graphics.DrawString('SMARTYAI OCR TEST', $font, [System.Drawing.Brushes]::Black, 20, 60); $bitmap.Save('${escapedFixturePath}', [System.Drawing.Imaging.ImageFormat]::Png) } finally { $font.Dispose(); $graphics.Dispose(); $bitmap.Dispose() }`
  ], { encoding: 'utf8', windowsHide: true });

  try {
    if (createFixture.status !== 0) throw new Error(createFixture.stderr || 'Unable to create Windows OCR fixture');
    const ocrResult = spawnSync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      path.join(root, 'native-ocr', 'windows_ocr.ps1'),
      '-ImagePath',
      fixturePath
    ], { encoding: 'utf8', windowsHide: true });
    const response = JSON.parse(ocrResult.stdout.trim());
    if (ocrResult.status !== 0 || !response.success || !/SMARTYAI/i.test(response.text || '')) {
      throw new Error(response.error || ocrResult.stderr || 'Windows OCR did not recognize the fixture text');
    }
  } finally {
    fs.rmSync(fixturePath, { force: true });
  }
}

console.log('Windows x64 packaging and capability contracts verified');