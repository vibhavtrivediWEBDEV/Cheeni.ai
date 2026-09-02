class AudioProvider {
  getStatus() {
    return { available: false, provider: 'unsupported', reason: 'System audio capture is unavailable on this platform' };
  }

  isAvailable() {
    return this.getStatus().available;
  }

  async startCapture() {
    throw new Error(this.getStatus().reason);
  }

  async stopCapture() {
    return { success: true, alreadyStopped: true };
  }
}

module.exports = { AudioProvider };