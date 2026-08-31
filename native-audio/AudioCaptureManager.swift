import Foundation
import CoreAudio
import AVFoundation

/**
 * Native Swift Module for Core Audio Tap Capture
 * Replaces BlackHole virtual audio driver
 * 
 * Requirements:
 * - macOS 14.2 or later
 * - NSAudioCaptureUsageDescription in Info.plist
 */

@objc public class AudioCaptureManager: NSObject {
    // MARK: - Properties
    private var tapID: AudioObjectID = kAudioObjectUnknown
    private var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
    private var audioQueue: AudioQueueRef?
    private var isCapturing = false
    private var audioBufferHandler: ((Data) -> Void)?
    
    // Audio format
    private var sampleRate: Float64 = 48000.0
    private var channels: UInt32 = 1 // Mono
    
    // MARK: - Initialization
    @objc public override init() {
        super.init()
        print("🎤 AudioCaptureManager initialized")
    }
    
    deinit {
        stopCapture()
    }
    
    // MARK: - Public Methods
    
    /**
     * Start capturing system audio using Core Audio Tap
     * @param processNames - Optional: specific processes to capture (e.g., ["Zoom", "Google Chrome"])
     *                       If empty, captures all system audio
     * @return - true if successful, false otherwise
     */
    @objc public func startCapture(processNames: [String] = []) -> Bool {
        guard !isCapturing else {
            print("⚠️ Already capturing")
            return true
        }
        
        print("🎧 Starting Core Audio Tap capture...")
        
        // Step 1: Create tap description
        let tapDescription = CATapDescription()
        tapDescription.name = "Meeting Assistant System Audio"
        
        // Configure tap
        tapDescription.isPrivate = false  // Visible to system
        tapDescription.muteBehavior = .noMute  // Don't mute speakers
        tapDescription.isMixdown = true  // Mix down to stereo/mono
        tapDescription.isMono = true  // Use mono (efficient for speech)
        tapDescription.isExclusive = false  // Share with other apps
        
        // Optionally specify processes to capture
        if !processNames.isEmpty {
            let pids = getProcessIDs(for: processNames)
            if !pids.isEmpty {
                tapDescription.processes = pids
                print("📍 Capturing specific processes: \(processNames) (PIDs: \(pids))")
            } else {
                print("⚠️ No matching processes found, capturing all system audio")
            }
        }
        
        // Step 2: Create the tap
        var tapID: AudioObjectID = kAudioObjectUnknown
        let createResult = AudioHardwareCreateProcessTap(tapDescription, &tapID)
        
        guard createResult == noErr else {
            print("❌ Failed to create audio tap: \(createResult)")
            return false
        }
        
        self.tapID = tapID
        print("✅ Audio tap created with ID: \(tapID)")
        
        // Step 3: Get tap UID
        var tapUID: CFString = "" as CFString
        var propertyAddress = AudioObjectPropertyAddress(
            mSelector: kAudioTapPropertyUID,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        var propertySize = UInt32(MemoryLayout<CFString>.stride)
        
        let uidResult = AudioObjectGetPropertyData(tapID, &propertyAddress, 0, nil, &propertySize, &tapUID)
        guard uidResult == noErr else {
            print("❌ Failed to get tap UID: \(uidResult)")
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        print("📍 Tap UID: \(tapUID)")
        
        // Step 4: Create aggregate device
        let deviceUID = UUID().uuidString
        let aggregateDescription: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Meeting Assistant Aggregate Device",
            kAudioAggregateDeviceUIDKey: deviceUID,
            kAudioAggregateDeviceSubDeviceListKey: [
                [
                    kAudioSubDeviceUIDKey: tapUID,
                    kAudioSubDeviceNameKey: "System Audio Tap"
                ]
            ]
        ]
        
        var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
        let aggregateResult = AudioHardwareCreateAggregateDevice(aggregateDescription as CFDictionary, &aggregateDeviceID)
        
        guard aggregateResult == noErr else {
            print("❌ Failed to create aggregate device: \(aggregateResult)")
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        self.aggregateDeviceID = aggregateDeviceID
        print("✅ Aggregate device created with ID: \(aggregateDeviceID)")
        
        // Step 5: Start audio queue
        let queueResult = startAudioQueue(deviceID: aggregateDeviceID)
        guard queueResult else {
            print("❌ Failed to start audio queue")
            cleanup()
            return false
        }
        
        isCapturing = true
        print("✅ System audio capture started successfully")
        return true
    }
    
    /**
     * Stop capturing system audio
     */
    @objc public func stopCapture() {
        guard isCapturing else { return }
        
        print("🛑 Stopping audio capture...")
        
        // Stop audio queue
        if let queue = audioQueue {
            AudioQueueStop(queue, true)
            AudioQueueDispose(queue)
            audioQueue = nil
        }
        
        // Cleanup
        cleanup()
        
        isCapturing = false
        print("✅ Audio capture stopped")
    }
    
    /**
     * Set callback for receiving audio buffers
     */
    @objc public func setAudioBufferHandler(handler: @escaping (Data) -> Void) {
        self.audioBufferHandler = handler
    }
    
    // MARK: - Private Methods
    
    private func cleanup() {
        // Destroy aggregate device
        if aggregateDeviceID != kAudioObjectUnknown {
            AudioHardwareDestroyAggregateDevice(aggregateDeviceID)
            aggregateDeviceID = kAudioObjectUnknown
        }
        
        // Destroy tap
        if tapID != kAudioObjectUnknown {
            AudioHardwareDestroyProcessTap(tapID)
            tapID = kAudioObjectUnknown
        }
    }
    
    private func getProcessIDs(for processNames: [String]) -> [pid_t] {
        var pids: [pid_t] = []
        
        for name in processNames {
            let task = Process()
            task.launchPath = "/usr/bin/pgrep"
            task.arguments = ["-i", name]
            
            let pipe = Pipe()
            task.standardOutput = pipe
            
            do {
                try task.run()
                task.waitUntilExit()
                
                let data = pipe.fileHandleForReading.readDataToEndOfFile()
                if let output = String(data: data, encoding: .utf8) {
                    let pidStrings = output.trimmingCharacters(in: .whitespacesAndNewlines).components(separatedBy: "\n")
                    for pidString in pidStrings {
                        if let pid = pid_t(pidString), pid > 0 {
                            pids.append(pid)
                        }
                    }
                }
            } catch {
                print("⚠️ Could not find process: \(name)")
            }
        }
        
        return pids
    }
    
    private func startAudioQueue(deviceID: AudioObjectID) -> Bool {
        // Define audio format
        var audioFormat = AudioStreamBasicDescription(
            mSampleRate: sampleRate,
            mFormatID: kAudioFormat LinearPCM,
            mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked,
            mBytesPerPacket: 2,
            mFramesPerPacket: 1,
            mBytesPerFrame: 2,
            mChannelsPerFrame: channels,
            mBitsPerChannel: 16,
            mReserved: 0
        )
        
        // Create audio queue
        var queue: AudioQueueRef?
        let context = Unmanaged.passUnretained(self).toOpaque()
        
        let queueResult = AudioQueueNewInput(
            &audioFormat,
            audioQueueCallback,
            context,
            nil,
            nil,
            0,
            &queue
        )
        
        guard queueResult == noErr, let audioQueue = queue else {
            print("❌ Failed to create audio queue: \(queueResult)")
            return false
        }
        
        self.audioQueue = audioQueue
        
        // Set device property
        var deviceIDVar = deviceID
        var propAddress = AudioObjectPropertyAddress(
            mSelector: kAudioQueueProperty_CurrentDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        
        AudioQueueSetProperty(
            audioQueue,
            kAudioQueueProperty_CurrentDevice,
            &deviceIDVar,
            UInt32(MemoryLayout<AudioObjectID>.size)
        )
        
        // Start queue
        let startResult = AudioQueueStart(audioQueue, nil)
        guard startResult == noErr else {
            print("❌ Failed to start audio queue: \(startResult)")
            return false
        }
        
        print("✅ Audio queue started")
        return true
    }
}

// MARK: - Audio Queue Callback

private func audioQueueCallback(
    _ userData: UnsafeMutableRawPointer?,
    _ queue: AudioQueueRef,
    _ buffer: AudioQueueBufferRef,
    _ startTime:UnsafePointer<AudioTimeStamp>,
    _ packetCount: UInt32,
    _ packetDescriptions:UnsafePointer<AudioStreamPacketDescription>?
) {
    guard let userData = userData else { return }
    
    let manager = Unmanaged<AudioCaptureManager>.fromOpaque(userData).takeUnretainedValue()
    
    // Get audio data
    let audioData = Data(bytes: buffer.pointee.mAudioData, count: Int(buffer.pointee.mAudioDataByteSize))
    
    // Send to handler
    manager.audioBufferHandler?(audioData)
    
    // Re-enqueue buffer
    AudioQueueEnqueueBuffer(queue, buffer, 0, nil)
}
