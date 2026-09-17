const { createAudioProvider } = require('../src/audio');

const windows = createAudioProvider('win32', {
  selectSource: async () => ({ id: 'screen:0:0', name: 'Primary display' })
});
const windowsStatus = windows.getStatus();
if (!windowsStatus.available || windowsStatus.provider !== 'electron-loopback' || windowsStatus.captureMode !== 'renderer') {
  throw new Error('Windows provider did not report renderer loopback availability');
}

Promise.resolve()
  .then(async () => {
    const started = await windows.startCapture();
    if (!started.success || started.sourceId !== 'screen:0:0') throw new Error('Windows provider did not select a display source');
    const stopped = await windows.stopCapture();
    if (!stopped.success || stopped.alreadyStopped) throw new Error('Windows provider did not stop capture');

    const unavailableWindows = createAudioProvider('win32');
    if (unavailableWindows.getStatus().available) throw new Error('Windows provider ignored its missing source selector');

    const unsupported = createAudioProvider('linux');
    if (unsupported.getStatus().available) throw new Error('Unsupported provider reported availability');

    console.log('Platform audio provider selection verified');
  })
  .catch(error => { console.error(error.message); process.exitCode = 1; });