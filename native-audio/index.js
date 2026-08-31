/**
 * Native Audio Capture Module
 * Exports Core Audio Tap functionality to Node.js/Electron
 */

const NativeAudioCapture = require('./build/Release/native_audio_capture.node');

module.exports = {
    NativeAudioCapture: NativeAudioCapture.NativeAudioCapture,
    
    /**
     * Helper function to create audio capture instance
     */
    createAudioCapture: () => {
        return new NativeAudioCapture.NativeAudioCapture();
    }
};
