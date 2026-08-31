#!/usr/bin/swift
/**
 * Swift Command-Line Tool for Core Audio Tap Capture
 * Compiles to standalone executable that Electron can spawn
 * 
 * Usage:
 *   swiftc -o audio_capture swift-audio-capture.swift
 *   ./audio_capture
 */

import Foundation
import CoreAudio
import AVFoundation

// MARK: - Audio Capture Manager
class AudioCaptureManager {
    private var tapID: AudioObjectID = kAudioObjectUnknown
    private var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
    private var isCapturing = false
    
    func startCapture() -> Bool {
        guard !isCapturing else { return true }
        
        print("🎧 Starting Core Audio Tap capture...")
        
        // Create tap description
        let tapDescription = CATapDescription()
        tapDescription.name = "Meeting Assistant System Audio"
        tapDescription.isPrivate = false
        // Don't set muteBehavior - use default (no muting)
        tapDescription.isMixdown = true
        tapDescription.isMono = true
        tapDescription.isExclusive = false
        
        // Create tap
        var tapID: AudioObjectID = kAudioObjectUnknown
        let createResult = AudioHardwareCreateProcessTap(tapDescription, &tapID)
        
        guard createResult == noErr else {
            print("{\"error\": \"Failed to create tap: \(createResult)\"}")
            return false
        }
        
        self.tapID = tapID
        fputs("✅ Tap created: \(tapID)\n", stderr)
        
        // Get tap UID
        var tapUID: CFString = "" as CFString
        var propertyAddress = AudioObjectPropertyAddress(
            mSelector: kAudioTapPropertyUID,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        var propertySize = UInt32(MemoryLayout<CFString>.stride)
        
        AudioObjectGetPropertyData(tapID, &propertyAddress, 0, nil, &propertySize, &tapUID)
        
        // Create aggregate device
        let deviceUID = UUID().uuidString
        let aggregateDescription: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Meeting Assistant Aggregate",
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
            print("{\"error\": \"Failed to create aggregate device: \(aggregateResult)\"}")
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        self.aggregateDeviceID = aggregateDeviceID
        
        // Output device info as JSON
        print("{\"success\": true, \"deviceID\": \(aggregateDeviceID), \"tapID\": \(tapID)}")
        
        isCapturing = true
        return true
    }
    
    func stopCapture() {
        guard isCapturing else { return }
        
        if aggregateDeviceID != kAudioObjectUnknown {
            AudioHardwareDestroyAggregateDevice(aggregateDeviceID)
            aggregateDeviceID = kAudioObjectUnknown
        }
        
        if tapID != kAudioObjectUnknown {
            AudioHardwareDestroyProcessTap(tapID)
            tapID = kAudioObjectUnknown
        }
        
        isCapturing = false
        print("{\"status\": \"stopped\"}")
    }
    
    deinit {
        stopCapture()
    }
}

// MARK: - Main
print("{\"status\": \"ready\", \"message\": \"Core Audio Tap capture tool\"}")

let manager = AudioCaptureManager()

// Handle signals
signal(SIGINT) { _ in
    print("\n{\"status\": \"shutting down\"}")
    exit(0)
}

// Keep running
RunLoop.main.run()
