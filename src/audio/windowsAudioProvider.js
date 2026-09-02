const { AudioProvider } = require('./audioProvider');

class WindowsAudioProvider extends AudioProvider {
  getStatus() {
    return {
      available: false,
      provider: 'windows-loopback',
      reason: 'Windows system-audio capture is not included in this build'
    };
  }
}

module.exports = { WindowsAudioProvider };