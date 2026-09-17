const { AudioProvider } = require('./audioProvider');

class WindowsAudioProvider extends AudioProvider {
  constructor(options = {}) {
    super();
    this.selectSource = options.selectSource;
    this.sourceId = null;
  }

  getStatus() {
    return {
      available: typeof this.selectSource === 'function',
      provider: 'electron-loopback',
      captureMode: 'renderer',
      reason: typeof this.selectSource === 'function'
        ? null
        : 'Windows system-audio source selection is unavailable'
    };
  }

  async startCapture() {
    if (!this.isAvailable()) throw new Error(this.getStatus().reason);
    const source = await this.selectSource();
    if (!source || typeof source.id !== 'string' || !source.id.startsWith('screen:')) {
      throw new Error('No valid Windows display source is available');
    }
    this.sourceId = source.id;
    return { success: true, method: 'electron-loopback', sourceId: source.id };
  }

  async stopCapture() {
    const alreadyStopped = this.sourceId === null;
    this.sourceId = null;
    return { success: true, alreadyStopped };
  }
}

module.exports = { WindowsAudioProvider };