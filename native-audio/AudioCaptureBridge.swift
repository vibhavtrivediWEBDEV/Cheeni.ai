import Foundation

/**
 * Objective-C Bridge for Node.js
 * Exposes AudioCaptureManager to JavaScript
 */

@objc public class AudioCaptureBridge: NSObject {
    private var manager: AudioCaptureManager?
    
    @objc public override init() {
        super.init()
        self.manager = AudioCaptureManager()
    }
    
    /**
     * Start system audio capture
     * @param processNames - Array of process names to capture (empty = all system audio)
     * @return - true if successful
     */
    @objc public func startCapture(_ processNames: [String]) -> Bool {
        return manager?.startCapture(processNames: processNames) ?? false
    }
    
    /**
     * Stop system audio capture
     */
    @objc public func stopCapture() {
        manager?.stopCapture()
    }
    
    /**
     * Set audio buffer callback
     * @param callback - JavaScript function to call with audio data
     */
    @objc public func setAudioBufferCallback(_ callback: @escaping (Data) -> Void) {
        manager?.setAudioBufferHandler(handler: callback)
    }
}
