#!/usr/bin/swift
/**
 * PRODUCTION-READY System Audio Capture using ScreenCaptureKit
 * 
 * Compilation:
 *   swiftc -O -o system_audio_capture audio-capture-proper.swift \
 *     -framework ScreenCaptureKit -framework AVFoundation -framework CoreAudio
 */

import Foundation
import ScreenCaptureKit
import AVFoundation

// MARK: - Audio Output Handler
class AudioOutputHandler: NSObject, SCStreamOutput {
    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio else { return }
        
        // Get audio buffer list
        let audioBufferList = unsafeBitCast(sampleBuffer.audioBufferList, to: UnsafeMutablePointer<AudioBufferList>.self)
        
        // Get audio data size
        let dataSize = Int(audioBufferList.pointee.mBuffers.mDataByteSize)
        guard dataSize > 0, let audioData = audioBufferList.pointee.mBuffers.mData else { return }
        
        // Convert to Data and base64
        let data = Data(bytes: audioData, count: dataSize)
        let base64String = data.base64EncodedString()
        
        // Send to stdout
        print("{\"audio\": \"\(base64String)\", \"size\": \(dataSize)}")
        fflush(stdout)
    }
}

// MARK: - System Audio Capturer
class SystemAudioCapturer {
    private var stream: SCStream?
    private let outputHandler = AudioOutputHandler()
    private let audioQueue = DispatchQueue(label: "com.meetingassistant.audio", qos: .userInteractive)
    
    func start() async throws {
        fputs("🎧 Requesting permission and finding displays...\n", stderr)
        
        // Get shareable content (triggers permission)
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
        
        guard let display = content.displays.first else {
            throw NSError(domain: "SystemAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: "No display found"])
        }
        
        fputs("✅ Permission granted, setting up audio capture...\n", stderr)
        
        // Create filter
        let filter = SCContentFilter(display: display, excludingWindows: [])
        
        // Configure stream (audio only)
        let config = SCStreamConfiguration()
        config.width = 2
        config.height = 2
        config.capturesAudio = true
        config.sampleRate = 16000  // 16kHz for speech
        config.channelCount = 1     // Mono
        config.excludesCurrentProcessAudio = false
        
        // Create and start stream
        stream = SCStream(filter: filter, configuration: config, delegate: nil)
        try stream!.addStreamOutput(outputHandler, type: .audio, sampleHandlerQueue: audioQueue)
        
        try await stream!.startCapture()
        
        fputs("✅ System audio capture started successfully\n", stderr)
        print("{\"status\": \"ready\"}")
        fflush(stdout)
    }
    
    func stop() async {
        try? await stream?.stopCapture()
        stream = nil
        fputs("✅ Stopped\n", stderr)
        print("{\"status\": \"stopped\"}")
        fflush(stdout)
    }
}

// Global reference
let capturer = SystemAudioCapturer()

// Signal handlers
func setupSignals() {
    signal(SIGINT) { _ in
        Task { await capturer.stop(); exit(0) }
    }
    signal(SIGTERM) { _ in
        Task { await capturer.stop(); exit(0) }
    }
}

// Main
func run() async {
    setupSignals()
    
    do {
        fputs("🎧 Initializing system audio capture...\n", stderr)
        try await capturer.start()
        fputs("🎧 Audio capture active. Press Ctrl+C to stop.\n", stderr)
        
        // Keep running
        RunLoop.main.run()
        
    } catch {
        fputs("❌ Error: \(error)\n", stderr)
        print("{\"error\": \"\(error.localizedDescription)\"}")
        fflush(stdout)
        exit(1)
    }
}

// Run async main
Task { await runprocess alive
        while true {
            try await Task.sleep(nanoseconds: 1_000_000_000)  // 1 second
        }
