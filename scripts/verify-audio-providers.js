const { createAudioProvider } = require('../src/audio');

const windows = createAudioProvider('win32');
const windowsStatus = windows.getStatus();
if (windowsStatus.available || windowsStatus.provider !== 'windows-loopback') {
  throw new Error('Windows provider did not report its truthful availability');
}

const unsupported = createAudioProvider('linux');
if (unsupported.getStatus().available) throw new Error('Unsupported provider reported availability');

console.log('Platform audio provider selection verified');