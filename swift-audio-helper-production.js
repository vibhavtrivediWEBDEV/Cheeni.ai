/**
 * Production-Ready System Audio Capture Helper
 * Uses ScreenCaptureKit API (macOS 12.3+)
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

class SystemAudioCaptureProduction {
  constructor() {
    this.swiftProcess = null;
    this.isCapturing = false;
    this.audioBufferCallback = null;
  }

  /**
   * Get Swift binary path
   */
  static getBinaryPath() {
    // In production, binary is unpacked to app.asar.unpacked
    const binaryName = 'system_audio_capture';
    let binaryPath;
    
    if (process.resourcesPath) {
      // Production: Check unpacked folder first
      binaryPath = path.join(process.resourcesPath, 'app.asar.unpacked', 'native-audio', binaryName);
      
      if (!fs.existsSync(binaryPath)) {
        // Fallback: ASAR path (won't work for execution, but for checking)
        binaryPath = path.join(__dirname, 'native-audio', binaryName);
      }
    } else {
      // Development
      binaryPath = path.join(__dirname, 'native-audio', binaryName);
    }
    
    if (!fs.existsSync(binaryPath)) {
      throw new Error('System audio capture binary not found at: ' + binaryPath);
    }
    
    return binaryPath;
  }

  /**
   * Check if system audio capture is available
   */
  static isAvailable() {
    try {
      // Check macOS version (ScreenCaptureKit requires macOS 12.3+)
      const os = require('os');
      const [major, minor] = os.release().split('.').map(Number);
      
      // macOS 12 is Darwin 21
      if (major < 21 || (major === 21 && minor < 4)) {
        console.warn('⚠️ System audio capture requires macOS 12.3 or later');
        return false;
      }
      
      // Check if binary exists
      const binaryPath = SystemAudioCaptureProduction.getBinaryPath();
      return fs.existsSync(binaryPath);
      
    } catch (error) {
      console.warn('⚠️ System audio capture not available:', error.message);
      return false;
    }
  }

  /**
   * Start system audio capture
   */
  startCapture(audioBufferCallback) {
    if (this.isCapturing) {
      console.warn('⚠️ Already capturing');
      return Promise.resolve({ success: true });
    }

    return new Promise((resolve, reject) => {
      let stdoutBuffer = '';
      let startSettled = false;

      const resolveStart = (result) => {
        if (!startSettled) {
          startSettled = true;
          resolve(result);
        }
      };

      const rejectStart = (error) => {
        if (!startSettled) {
          startSettled = true;
          reject(error);
        }
      };

      try {
        const binaryPath = SystemAudioCaptureProduction.getBinaryPath();
        
        console.log('🎧 Starting system audio capture via ScreenCaptureKit...');
        
        this.audioBufferCallback = audioBufferCallback;
        
        // Spawn Swift process
        this.swiftProcess = spawn(binaryPath, [], {
          cwd: path.dirname(binaryPath),
          env: { ...process.env }
        });

        // Handle stdout (audio data and status messages)
        this.swiftProcess.stdout.on('data', (data) => {
          stdoutBuffer += data.toString();
          const lines = stdoutBuffer.split('\n');
          stdoutBuffer = lines.pop() || '';

          for (const line of lines) {
            const output = line.trim();
            if (!output) continue;

            try {
              const json = JSON.parse(output);
              
              if (json.status === 'ready') {
                this.isCapturing = true;
                console.log('✅ System audio capture started');
                resolveStart({ success: true, method: 'ScreenCaptureKit' });
              
                // DEBUG: Send test buffers every 100ms to test callback chain
                if (process.env.DEBUG_AUDIO === 'true') {
                  console.log('🔴 DEBUG MODE: Sending fake audio buffers...');
                  let counter = 0;
                  const testInterval = setInterval(() => {
                    if (!this.isCapturing) {
                      clearInterval(testInterval);
                      return;
                    }
                    
                    // Send fake buffer
                    const fakeBuffer = Buffer.alloc(2048, counter % 256);
                    console.log('🧪 FAKE buffer:', fakeBuffer.byteLength, 'bytes');
                    if (this.audioBufferCallback) {
                      this.audioBufferCallback(fakeBuffer);
                    }
                    counter++;
                  }, 100);
                }
                
              } else if (json.audio) {
                const audioBuffer = Buffer.from(json.audio, 'base64');
                if (this.audioBufferCallback) {
                  this.audioBufferCallback(audioBuffer);
                }
              } else if (json.error) {
                console.error('❌ Swift error:', json.error);
                rejectStart(new Error(json.error));
              }
            } catch (error) {
              console.log('Swift:', output);
            }
          }
        });

        // Handle stderr (debug logs)
        this.swiftProcess.stderr.on('data', (data) => {
          console.error('Swift (stderr):', data.toString().trim());
        });

        // Handle errors
        this.swiftProcess.on('error', (error) => {
          console.error('❌ Swift process error:', error);
          this.isCapturing = false;
          rejectStart(error);
        });

        // Handle exit
        this.swiftProcess.on('exit', (code) => {
          try {
            console.log(`Swift process exited with code ${code}`);
          } catch (e) {
            // EPIPE is expected if parent process closed pipe
          }
          this.isCapturing = false;
          rejectStart(new Error(`System audio process exited before startup (code ${code})`));
        });

      } catch (error) {
        console.error('❌ Failed to start audio capture:', error);
        rejectStart(error);
      }
    });
  }

  /**
   * Stop system audio capture
   */
  stopCapture() {
    if (!this.swiftProcess) {
      return Promise.resolve({ success: true, alreadyStopped: true });
    }

    console.log('🛑 Stopping system audio capture...');
    const swiftProcess = this.swiftProcess;
    this.isCapturing = false;

    return new Promise((resolve) => {
      let settled = false;
      let forceStopTimer;

      const finishStop = (forced = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(forceStopTimer);

        if (this.swiftProcess === swiftProcess) {
          this.swiftProcess = null;
          this.audioBufferCallback = null;
        }

        console.log(forced
          ? '✅ System audio capture force-stopped'
          : '✅ System audio capture stopped');
        resolve({ success: true, forced });
      };

      swiftProcess.once('exit', () => finishStop(false));

      // Let Swift stop ScreenCaptureKit and flush its final audio buffers.
      if (!swiftProcess.kill('SIGINT')) {
        finishStop(true);
        return;
      }

      forceStopTimer = setTimeout(() => {
        if (!settled) {
          swiftProcess.kill('SIGKILL');
          finishStop(true);
        }
      }, 500);
    });
  }
}

module.exports = { SystemAudioCaptureProduction };
