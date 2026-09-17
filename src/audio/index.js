function createAudioProvider(platform = process.platform, options = {}) {
  if (platform === 'darwin') {
    const { MacAudioProvider } = require('./macAudioProvider');
    return new MacAudioProvider();
  }
  if (platform === 'win32') {
    const { WindowsAudioProvider } = require('./windowsAudioProvider');
    return new WindowsAudioProvider(options);
  }
  const { AudioProvider } = require('./audioProvider');
  return new AudioProvider();
}

module.exports = { createAudioProvider };