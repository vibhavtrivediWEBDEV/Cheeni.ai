/**
 * Swift Audio Capture Helper for Electron
 * Spawns Swift executable to handle Core Audio Tap capture
 * Avoids complex native module compilation
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

class SwiftAudioCapture {
  constructor() {
    this.swiftProcess = null;
    this.isCapturing = false;
    this.audioBufferCallback = null;
    this.deviceID = null;
  }
  
  /**
   * Compile Swift audio capture tool if needed
   */
  static compileIfNeeded() {
    const swiftSource = path.join(__dirname, 'native-audio', 'swift-audio-capture.swift');
    const swiftBinary = path.join(__dirname, 'native-audio', 'audio_capture');
    
    // Check if binary exists
    if (fs.existsSync(swiftBinary)) {
      console.log('✓ Swift audio capture binary found');
      return swiftBinary;
    }
    
    // Compile Swift tool
    console.log('🔨 Compiling Swift audio capture tool...');
    const { execSync } = require('child_process');
    
    try {
      execSync(`swiftc -o "${swiftBinary}" "${swiftSource}"`, {
        stdio: 'inherit'
      });
      console.log('✅ Swift audio capture tool compiled');
      return swiftBinary;
    } catch (error) {
      console.error('❌ Failed to compile Swift tool:', error.message);
      return null;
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
      const swiftBinary = SwiftAudioCapture.compileIfNeeded();
      
      if (!swiftBinary) {
        reject(new Error('Swift audio capture tool not available'));
        return;
      }
      
      console.log('🎧 Starting Swift audio capture...');
      
      this.audioBufferCallback = audioBufferCallback;
      this.swiftProcess = spawn(swiftBinary, [], {
        cwd: path.dirname(swiftBinary)
      });
      
      // Handle stdout (JSON messages)
      this.swiftProcess.stdout.on('data', (data) => {
        const output = data.toString().trim();
        console.log('Swift:', output);
        
        try {
          const json = JSON.parse(output);
          
          if (json.success && json.deviceID) {
            this.deviceID = json.deviceID;
            this.isCapturing = true;
            resolve({ success: true, deviceID: json.deviceID });
          } else if (json.error) {
            reject(new Error(json.error));
          }
        } catch (err) {
          // Not JSON, just log output
        }
      });
      
      // Handle stderr (debug logs)
      this.swiftProcess.stderr.on('data', (data) => {
        console.error('Swift (stderr):', data.toString().trim());
      });
      
      // Handle errors
      this.swiftProcess.on('error', (error) => {
        console.error('❌ Swift process error:', error);
        reject(error);
      });
      
      // Handle exit
      this.swiftProcess.on('exit', (code) => {
        console.log('Swift process exited with code:', code);
        this.isCapturing = false;
      });
    });
  }
  
  /**
   * Stop system audio capture
   */
  stopCapture() {
    if (!this.swiftProcess) return;
    
    console.log('🛑 Stopping Swift audio capture...');
    
    // Send SIGINT to gracefully shutdown
    this.swiftProcess.kill('SIGINT');
    this.swiftProcess = null;
    this.isCapturing = false;
    this.deviceID = null;
    
    console.log('✅ Swift audio capture stopped');
  }
  
  /**
   * Check if Swift audio capture is available
   */
  static isAvailable() {
    try {
      const swiftVersion = require('child_process').execSync('swift --version', { encoding: 'utf8' });
      console.log('✓ Swift available:', swiftVersion.split('\n')[0]);
      return true;
    } catch (error) {
      console.warn('⚠️ Swift not available');
      return false;
    }
  }
}

module.exports = { SwiftAudioCapture };
