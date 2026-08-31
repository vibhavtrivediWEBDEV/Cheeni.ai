#!/usr/bin/swift
/**
 * Production-Ready Core Audio Tap with ScreenCaptureKit
 * 
 * This uses ScreenCaptureKit API (macOS 12.3+) to capture system audio
 * More reliable than Core Audio Taps for production use
 * 
 * Compilation:
 *   swiftc -O -o system_audio_capture system-audio-screencapture.swift \
 *     -framework ScreenCaptureKit -framework AVFoundation -framework CoreAudio
 * 
 * Usage:
 *   ./system_audio_capture
 */

import Foundation
import ScreenCaptureKit
import AVFoundation
import CoreAudio

// MARK: - System Audio Capture using ScreenCaptureKit
class SystemAudioCapturer {
    private var stream: SCStream?
    private let audioQueue = DispatchQueue(label: "com.meetingassistant.audio", qos: .userInteractive)
    private var isCapturing = false
    
    // Audio format for STT (16kHz mono 16-bit PCM)
    private let targetSampleRate: Double = 16000
    private let targetChannels: UInt32 = 1
    
    func startCapture() async throws {
        guard !isCapturing else {
            fputs("⚠️ Already capturing\n", stderr)
            return
        }
        
        fputs("🎧 Requesting screen recording permission...\n", stderr)
        
        // Request permission
        let content = try await SCShareableContent.excludingDesktopWindows(
            false,
            onScreenWindowsOnly: false
        )
        
        fputs("✅ Permission granted, finding audio device...\n", stderr)
        
        // Create audio capture configuration
        let audioConfig = SCStreamConfiguration()
        audioConfig.capturesAudio = true
        audioConfig.sampleRate = targetSampleRate
        audioConfig.channelCount = targetChannels
        
        // Create stream
        let filter = SCContentFilter(
            display: content.displays.first!,
            excludingWindows: []
        )
        
        let stream = SCStream(filter: filter, configuration: audioConfig, delegate: nil)
        
        // Add audio stream handler
        try stream.addStreamOutput(
            AudioStreamOutput(),
            type: .audio,
            sampleHandlerQueue: audioQueue
        )
        
        self.stream = stream
        
        // Start stream
        try await stream.startCapture()
        
        isCapturing = true
        
        // Send ready signal to parent process
        print("{\"status\": \"ready\", \"message\": \"System audio capture started\"}")
        fflush(stdout)
        
        fputs("✅ System audio capture started successfully\n", stderr)
    }
    
    func stopCapture() {
        guard isCapturing else { return }
        
        Task {
            try? await stream?.stopCapture()
            stream = nil
            isCapturing = false
            
            print("{\"status\": \"stopped\"}")
            fflush(stdout)
            
            fputs("✅ System audio capture stopped\n", stderr)
        }
    }
}

// MARK: - Audio Stream Output Handler
class AudioStreamOutput: NSObject, SCStreamOutput {
    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, ofType type: SCStreamOutputType) {
        guard type == .audio else { return }
        
        // Get audio buffer
        guard let audioBuffer = sampleBuffer.audioBufferList else {
            return
        }
        
        // Get audio data
        let audioData = Data(bytes: audioBuffer.mBuffers.mData!, count: Int(audioBuffer.mBuffers.mDataByteSize))
        
        // Send to stdout as base64
        let base64String = audioData.base64EncodedString()
        print("{\"audio\": \"\(base64String)\", \"size\": \(audioData.count)}")
        fflush(stdout)
    }
}

// MARK: - Main
let capturer = SystemAudioCapturer()

// Handle signals
signal(SIGINT) { _ in
    fputs("\n🛑 Received SIGINT, stopping capture...\n", stderr)
    capturer.stopCapture()
    exit(0)
}

signal(SIGTERM) { _ in
    fputs("\n🛑 Received SIGTERM, stopping capture...\n", stderr)
    capturer.stopCapture()
    exit(0)
}

// Start capture
Task {
    do {
        try await capturer.startCapture()
        
        // Keep running
        print("{\"status\": \"running\"}")
        fflush(stdout)
        
        RunLoop.main.run()
        
    } catch {
        fputs("❌ Failed to start capture: \(error)\n", stderr)
        print("{\"error\": \"\(error.localizedDescription)\"}")
        fflush(stdout)
        exit(1)
    }
}

RunLoop.main.run()
