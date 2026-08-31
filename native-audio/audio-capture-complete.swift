#!/usr/bin/swift
/**
 * Complete Core Audio Tap Capture with Audio Streaming
 * 
 * This creates a Core Audio Tap, sets up an AudioQueue, and streams
 * PCM audio data back to Node.js via stdout.
 * 
 * Compilation:
 *   swiftc -O -o audio_capture audio-capture-complete.swift
 * 
 * Usage:
 *   ./audio_capture
 * 
 * Output:
 *   - JSON status messages on stdout
 *   - Binary PCM audio data on stdout (after successful init)
 *   - Debug logs on stderr
 */

import Foundation
import CoreAudio
import AVFoundation
import AudioToolbox

// MARK: - Audio Tap Capture Manager
class AudioTapCaptureManager {
    // MARK: Properties
    private var tapID: AudioObjectID = kAudioObjectUnknown
    private var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
    private var audioQueue: AudioQueueRef?
    private var isCapturing = false
    
    // Audio format (16kHz mono for speech recognition)
    private let sampleRate: Float64 = 16000.0
    private let channels: UInt32 = 1
    private let bitsPerChannel: UInt32 = 16
    private let framesPerBuffer: UInt32 = 8192
    
    // MARK: - Initialization
    init() {
        fputs("🎤 AudioTapCaptureManager initialized\n", stderr)
    }
    
    deinit {
        stopCapture()
    }
    
    // MARK: - Public Methods
    
    /**
     * Start capturing system audio using Core Audio Tap
     * Returns true if successful, false otherwise
     */
    func startCapture() -> Bool {
        guard !isCapturing else {
            fputs("⚠️ Already capturing\n", stderr)
            return true
        }
        
        fputs("🎧 Starting Core Audio Tap capture...\n", stderr)
        
        // Step 1: Check macOS version (Core Audio Tap requires macOS 14.2+)
        guard checkMacOSVersion() else {
            sendError("Core Audio Tap requires macOS 14.2 or later")
            return false
        }
        
        // Step 2: Create tap description
        let tapDescription = CATapDescription()
        tapDescription.name = "Meeting Assistant System Audio Capture"
        tapDescription.isPrivate = false
        tapDescription.muteBehavior = .noMute  // Don't mute system audio
        tapDescription.isMixdown = true
        tapDescription.isMono = true
        tapDescription.isExclusive = false
        
        fputs("📍 Creating audio tap...\n", stderr)
        
        // Step 3: Create the tap
        var tapID: AudioObjectID = kAudioObjectUnknown
        let createResult = AudioHardwareCreateProcessTap(tapDescription, &tapID)
        
        guard createResult == noErr else {
            sendError("Failed to create audio tap: \(createResult)")
            return false
        }
        
        self.tapID = tapID
        fputs("✅ Audio tap created: \(tapID)\n", stderr)
        
        // Step 4: Get tap UID
        var tapUID: Unmanaged<CFString>?
        var propertyAddress = AudioObjectPropertyAddress(
            mSelector: kAudioTapPropertyUID,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        
        let uidResult = AudioObjectCopyPropertyDescriptor(tapID, &propertyAddress, 0, nil, &tapUID)
        
        guard uidResult == noErr, let uid = tapUID?.takeRetainedValue() as String? else {
            sendError("Failed to get tap UID")
            cleanup()
            return false
        }
        
        fputs("📍 Tap UID: \(uid)\n", stderr)
        
        // Step 5: Create aggregate device to read from tap
        let deviceUID = "com.meetingassistant.audiotap.\(UUID().uuidString)"
        
        var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
        let aggregateDescription: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Meeting Assistant Tap Device",
            kAudioAggregateDeviceUIDKey: deviceUID,
            kAudioAggregateDeviceSubDeviceListKey: [
                [
                    kAudioSubDeviceUIDKey: uid,
                    kAudioSubDeviceNameKey: "System Audio Tap"
                ]
            ]
        ]
        
        fputs("🔨 Creating aggregate device...\n", stderr)
        let aggregateResult = AudioHardwareCreateAggregateDevice(aggregateDescription as CFDictionary, &aggregateDeviceID)
        
        guard aggregateResult == noErr else {
            sendError("Failed to create aggregate device: \(aggregateResult)")
            cleanup()
            return false
        }
        
        self.aggregateDeviceID = aggregateDeviceID
        fputs("✅ Aggregate device created: \(aggregateDeviceID)\n", stderr)
        
        // Step 6: Start audio queue to read from aggregate device
        let queueResult = startAudioQueue(deviceID: aggregateDeviceID)
        
        guard queueResult else {
            sendError("Failed to start audio queue")
            cleanup()
            return false
        }
        
        isCapturing = true
        
        // Send success message to Node.js
        sendSuccess(deviceID: aggregateDeviceID, tapID: tapID)
        
        fputs("✅ System audio capture started successfully\n", stderr)
        return true
    }
    
    /**
     * Stop capturing and cleanup resources
     */
    func stopCapture() {
        guard isCapturing else { return }
        
        fputs("🛑 Stopping audio capture...\n", stderr)
        
        // Stop audio queue
        if let queue = audioQueue {
            AudioQueueStop(queue, true)
            AudioQueueDispose(queue, true)
            audioQueue = nil
        }
        
        // Cleanup
        cleanup()
        
        isCapturing = false
        sendStatus("stopped")
        
        fputs("✅ Audio capture stopped\n", stderr)
    }
    
    // MARK: - Private Methods
    
    /**
     * Check if macOS version supports Core Audio Tap (14.2+)
     */
    private func checkMacOSVersion() -> Bool {
        let version = ProcessInfo.processInfo.operatingSystemVersion
        let supported = version.majorVersion >= 14 && version.minorVersion >= 2
        fputs("macOS version: \(version), supported: \(supported)\n", stderr)
        return supported
    }
    
    /**
     * Start AudioQueue to read PCM data from aggregate device
     */
    private func startAudioQueue(deviceID: AudioObjectID) -> Bool {
        fputs("🎧 Setting up audio queue...\n", stderr)
        
        // Define audio format (16kHz mono 16-bit PCM - optimal for STT)
        var audioFormat = AudioStreamBasicDescription(
            mSampleRate: sampleRate,
            mFormatID: kAudioFormatLinearPCM,
            mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked,
            mBytesPerPacket: 2,
            mFramesPerPacket: 1,
            mBytesPerFrame: 2,
            mChannelsPerFrame: channels,
            mBitsPerChannel: bitsPerChannel,
            mReserved: 0
        )
        
        // Create audio queue
        var queue: AudioQueueRef?
        let createResult = AudioQueueNewInput(
            &audioFormat,
            audioQueueCallback,
            Unmanaged.passUnretained(self).toOpaque(),
            nil,
            nil,
            0,
            &queue
        )
        
        guard createResult == noErr, let audioQueue = queue else {
            fputs("❌ Failed to create audio queue: \(createResult)\n", stderr)
            return false
        }
        
        self.audioQueue = audioQueue
        
        // Set the audio device
        var deviceIDVar = deviceID
        let setDeviceResult = AudioQueueSetProperty(
            audioQueue,
            kAudioQueueProperty_CurrentDevice,
            &deviceIDVar,
            UInt32(MemoryLayout<AudioObjectID>.size)
        )
        
        guard setDeviceResult == noErr else {
            fputs("❌ Failed to set audio device: \(setDeviceResult)\n", stderr)
            return false
        }
        
        // Start the queue
        let startResult = AudioQueueStart(audioQueue, nil)
        
        guard startResult == noErr else {
            fputs("❌ Failed to start audio queue: \(startResult)\n", stderr)
            return false
        }
        
        fputs("✅ Audio queue started\n", stderr)
        return true
    }
    
    /**
     * Cleanup resources
     */
    private func cleanup() {
        if aggregateDeviceID != kAudioObjectUnknown {
            AudioHardwareDestroyAggregateDevice(aggregateDeviceID)
            aggregateDeviceID = kAudioObjectUnknown
        }
        
        if tapID != kAudioObjectUnknown {
            AudioHardwareDestroyProcessTap(tapID)
            tapID = kAudioObjectUnknown
        }
    }
    
    // MARK: - Output Helpers
    
    private func sendSuccess(deviceID: AudioObjectID, tapID: AudioObjectID) {
        let message: [String: Any] = [
            "success": true,
            "deviceID": Int(deviceID),
            "tapID": Int(tapID),
            "sampleRate": sampleRate,
            "channels": channels
        ]
        outputJSON(message)
    }
    
    private func sendError(_ message: String) {
        fputs("❌ Error: \(message)\n", stderr)
        outputJSON(["error": message])
    }
    
    private func sendStatus(_ status: String) {
        outputJSON(["status": status])
    }
    
    private func outputJSON(_ dict: [String: Any]) {
        if let data = try? JSONSerialization.data(withJSONObject: dict, options: []),
           let str = String(data: data, encoding: .utf8) {
            print(str)
            fflush(stdout)
        }
    }
}

// MARK: - Audio Queue Callback

/**
 * AudioQueue callback - called when audio buffer is filled
 * This sends PCM audio data back to Node.js
 */
private func audioQueueCallback(
    _ userData: UnsafeMutableRawPointer,
    _ queue: AudioQueueRef,
    _ buffer: AudioQueueBufferRef,
    _ startTime: UnsafePointer<AudioTimeStamp>,
    _ numPackets: UInt32,
    _ packetDescriptions: UnsafePointer<AudioStreamPacketDescription>?
) {
    let manager = Unmanaged<AudioTapCaptureManager>.fromOpaque(userData).takeUnretainedValue()
    
    guard let bufferData = buffer.pointee.mAudioData else {
        return
    }
    
    let dataSize = Int(buffer.pointee.mAudioDataByteSize)
    
    // Convert to base64 for safe transmission over stdout
    let audioData = Data(bytes: bufferData, count: dataSize)
    let base64String = audioData.base64EncodedString()
    
    // Send audio chunk as JSON
    // Format: {"audio": "base64_encoded_pcm_data", "size": 1234}
    print("{\"audio\": \"\(base64String)\", \"size\": \(dataSize)}")
    fflush(stdout)
    
    // Re-enqueue the buffer
    AudioQueueEnqueueBuffer(queue, buffer, 0, nil)
}

// MARK: - Main Entry Point

// Create manager
let manager = AudioTapCaptureManager()

// Handle signals for graceful shutdown
signal(SIGINT) { _ in
    fputs("\n🛑 Received SIGINT, shutting down...\n", stderr)
    manager.stopCapture()
    exit(0)
}

signal(SIGTERM) { _ in
    fputs("\n🛑 Received SIGTERM, shutting down...\n", stderr)
    manager.stopCapture()
    exit(0)
}

// Start capture
fputs("🚀 Starting audio capture...\n", stderr)
let success = manager.startCapture()

if !success {
    fputs("❌ Failed to start audio capture\n", stderr)
    exit(1)
}

// Keep running - audio data will be streamed via callback
fputs("🎧 Audio capture running. Press Ctrl+C to stop.\n", stderr)
RunLoop.main.run()
