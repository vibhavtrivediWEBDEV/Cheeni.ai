/**
 * Cross-platform system audio facade.
 */

const { ipcMain } = require('electron');
const { createAudioProvider } = require('./src/audio');

class SystemAudioCapture {
  constructor(provider = createAudioProvider()) {
    this.provider = provider;
    this.isCapturing = false;
    this.audioBufferCallback = null;
  }
  
  /**
   * Start capturing system audio
   */
  async startCapture(processNames = [], audioCallback) {
    if (this.isCapturing) {
      console.warn('⚠️ Already capturing system audio');
      return true;
    }
    
    try {
      const status = this.getStatus();
      if (!status.available) return { success: false, error: status.reason, provider: status.provider };
      this.audioBufferCallback = audioCallback;
      const result = await this.provider.startCapture(processNames, (audioBuffer) => {
        if (this.audioBufferCallback) {
          this.audioBufferCallback(audioBuffer);
        }
      });
      if (result && result.success) {
        this.isCapturing = true;
      }
      return result;
    } catch (error) {
      console.error('❌ System audio capture error:', error);
      return { success: false, error: error.message };
    }
  }
  
  /**
   * Stop capturing system audio
   */
  async stopCapture() {
    if (!this.isCapturing) {
      this.isCapturing = false;
      return { success: true, alreadyStopped: true };
    }
    const result = await this.provider.stopCapture();
    this.isCapturing = false;
    this.audioBufferCallback = null;
    return result;
  }
  
  /**
   * Check if ScreenCaptureKit audio capture is available
   */
  isAvailable() {
    return this.provider.isAvailable();
  }

  getStatus() {
    return this.provider.getStatus();
  }
}

// Singleton instance
let systemAudioCapture = null;

function configureSystemAudioCapture(provider) {
  if (systemAudioCapture?.isCapturing) throw new Error('Cannot replace the active system-audio provider');
  systemAudioCapture = new SystemAudioCapture(provider);
  return systemAudioCapture;
}

/**
 * Get or create SystemAudioCapture instance
 */
function getSystemAudioCapture() {
  if (!systemAudioCapture) {
    systemAudioCapture = new SystemAudioCapture();
  }
  return systemAudioCapture;
}

/**
 * Register IPC handlers for system audio capture
 */
function registerSystemAudioIPC(assertTrustedIpcEvent) {
  const handle = (channel, listener) => {
    ipcMain.handle(channel, (event, ...args) => {
      assertTrustedIpcEvent(event);
      return listener(event, ...args);
    });
  };

  /**
   * Check if Core Audio Tap is available
   */
  handle('system-audio:is-available', async () => {
    const capture = getSystemAudioCapture();
    return capture.getStatus();
  });
  
  /**
   * Start system audio capture
   */
  handle('system-audio:start', async (event, processNames = []) => {
    if (!Array.isArray(processNames) || processNames.length > 20 || processNames.some(name => typeof name !== 'string' || name.length > 200)) {
      return { success: false, error: 'Invalid system-audio process list' };
    }
    const capture = getSystemAudioCapture();
    
    return new Promise((resolve) => {
      capture.startCapture(processNames, (audioBuffer) => {
        // Send audio buffer to renderer
        event.sender.send('system-audio-buffer', audioBuffer);
      })
      .then(result => {
        if (result === true) {
          resolve({ success: true, method: 'core-audio-tap' });
          return;
        }

        resolve({
          ...result,
          success: result?.success === true,
          method: result?.method || capture.getStatus().provider
        });
      })
      .catch(error => {
        console.error('❌ System audio start error:', error);
        resolve({ success: false, error: error.message });
      });
    });
  });
  
  /**
   * Stop system audio capture
   */
  handle('system-audio:stop', async () => {
    const capture = getSystemAudioCapture();
    return await capture.stopCapture();
  });
}

module.exports = {
  SystemAudioCapture,
  configureSystemAudioCapture,
  getSystemAudioCapture,
  registerSystemAudioIPC
};
