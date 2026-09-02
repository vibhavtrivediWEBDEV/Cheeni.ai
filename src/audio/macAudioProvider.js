const { AudioProvider } = require('./audioProvider');
const { SystemAudioCaptureProduction } = require('../../swift-audio-helper-production');

class MacAudioProvider extends AudioProvider {
  constructor() {
    super();
    this.capture = new SystemAudioCaptureProduction();
  }

  getStatus() {
    const available = SystemAudioCaptureProduction.isAvailable();
    return {
      available,
      provider: 'screen-capture-kit',
      reason: available ? null : 'The signed macOS system-audio helper is missing or incompatible'
    };
  }

  startCapture(processNames, audioCallback) {
    return this.capture.startCapture(audioCallback);
  }

  stopCapture() {
    return this.capture.stopCapture();
  }
}

module.exports = { MacAudioProvider };