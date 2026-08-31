/**
 * System Audio Capture using Core Audio Taps
 * Replaces BlackHole - no virtual driver installation required
 * 
 * Requirements:
 * - macOS 14.2 or later
 * - NSAudioCaptureUsageDescription in Info.plist
 * - Audio capture permission (system will prompt)
 */

const { ipcMain } = require('electron');
const path = require('path');
const { SystemAudioCaptureProduction } = require('./swift-audio-helper-production');

class SystemAudioCapture {
  constructor() {
    this.audioCapture = null;
    this.isCapturing = false;
    this.audioBufferCallback = null;
    
    // Don't log in constructor - can cause EPIPE errors
    // console.log('✅ SystemAudioCapture initialized (ScreenCaptureKit)');
  }
  
  /**
   * Start capturing system audio
   */
  async startCapture(processNames = [], audioCallback) {
    if (this.isCapturing) {
      console.warn('⚠️ Already capturing system audio');
      return true;
    }
    
    console.log('🎧 Starting system audio capture via ScreenCaptureKit...');
    
    try {
      // Create production audio capture instance
      this.audioCapture = new SystemAudioCaptureProduction();
      
      // Store callback
      this.audioBufferCallback = audioCallback;
      
      // Start capture
      const result = await this.audioCapture.startCapture((audioBuffer) => {
        if (this.audioBufferCallback) {
          this.audioBufferCallback(audioBuffer);
        }
      });
      
      if (result && result.success) {
        this.isCapturing = true;
        console.log('✅ ScreenCaptureKit audio capture started');
      } else {
        console.error('❌ Failed to start audio capture');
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
    if (!this.audioCapture) {
      this.isCapturing = false;
      return { success: true, alreadyStopped: true };
    }
    
    console.log('🛑 Stopping Swift audio capture...');
    
    const result = await this.audioCapture.stopCapture();
    this.audioCapture = null;
    
    this.isCapturing = false;
    this.audioBufferCallback = null;
    
    console.log('✅ Swift audio capture stopped');
    return result;
  }
  
  /**
   * Check if ScreenCaptureKit audio capture is available
   */
  isAvailable() {
    return SystemAudioCaptureProduction.isAvailable();
  }
}

// Singleton instance
let systemAudioCapture = null;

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
function registerSystemAudioIPC() {
  /**
   * Check if Core Audio Tap is available
   */
  ipcMain.handle('system-audio:is-available', async () => {
    const capture = getSystemAudioCapture();
    const available = capture.isAvailable();
    return { available }; // Return object with available property
  });
  
  /**
   * Start system audio capture
   */
  ipcMain.handle('system-audio:start', async (event, processNames = []) => {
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
          method: result?.method || 'core-audio-tap'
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
  ipcMain.handle('system-audio:stop', async () => {
    const capture = getSystemAudioCapture();
    return await capture.stopCapture();
  });
}

module.exports = {
  SystemAudioCapture,
  getSystemAudioCapture,
  registerSystemAudioIPC
};
