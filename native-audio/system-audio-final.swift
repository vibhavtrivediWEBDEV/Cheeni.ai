#!/usr/bin/swift
/**
 * PRODUCTION-READY System Audio Capture
 * Uses ScreenCaptureKit API (macOS 12.3+)
 * 
 * This API works on ALL modern macOS versions and captures system audio reliably
 * No virtual drivers needed, no complex Core Audio setup
 * 
 * Compilation:
 *   swiftc -O -o system_audio_capture system-audio-final.swift \
 *     -framework ScreenCaptureKit -framework AVFoundation -framework CoreAudio
 */

import Foundation
import ScreenCaptureKit
import AVFoundation

// MARK: - Audio Stream Output Handler
class AudioOutputHandler: NSObject, SCStreamOutput {
    var bufferCount = 0
    
    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio else { 
            // fputs("⚠️ Non-audio sample received: \\(type)\\n", stderr)
            return 
        }
        
        bufferCount += 1
        
        // Get audio buffer - FIXED: use audioBufferList directly
        guard let audioBufferList = sampleBuffer.audioBufferList else { 
            fputs("❌ No audio buffer list in sample\\n", stderr)
            return 
        }
        
        // Calculate size
        let dataSize = Int(audioBufferList.pointee.mBuffers.mDataByteSize)
        guard dataSize > 0, let audioData = audioBufferList.pointee.mBuffers.mData else { 
            fputs("❌ Empty audio buffer: size=\(dataSize)\n", stderr)
            return 
        }
        
        // Log every 50 buffers
        if bufferCount % 50 == 0 {
            fputs("📦 Audio buffer #\(bufferCount): \(dataSize) bytes\n", stderr)
        }
        
        // Convert to Data and then base64
        let data = Data(bytes: audioData, count: dataSize)
        let base64String = data.base64EncodedString()
        
        // Send to stdout (Node.js will read this)
        print("{\"audio\": \"\(base64String)\", \"size\": \(dataSize)}")
        fflush(stdout)
    }
    
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        fputs("❌ Stream error: \(error)\n", stderr)
        print("{\"error\": \"\(error.localizedDescription)\"}")
        fflush(stdout)
    }
}

// MARK: - System Audio Capturer
class SystemAudioCapturer {
    private var stream: SCStream?
    private var outputHandler: AudioOutputHandler?
    private let audioQueue = DispatchQueue(label: "com.meetingassistant.audio", qos: .userInteractive)
    
    func start() async throws {
        // Get shareable content (this triggers permission dialog)
        fputs("🎧 Requesting screen recording permission...\n", stderr)
        
        guard let content = try? await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false) else {
            throw NSError(domain: "SystemAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: "Permission denied or no displays found"])
        }
        
        guard let display = content.displays.first else {
            throw NSError(domain: "SystemAudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "No display found"])
        }
        
        fputs("✅ Permission granted, setting up audio capture...\n", stderr)
        
        // Create content filter for entire display
        let filter = SCContentFilter(display: display, excludingWindows: [])
        
        // Create stream configuration
        let config = SCStreamConfiguration()
        config.width = 2  // Minimal video (we only want audio)
        config.height = 2
        config.minimumFrameInterval = CMTime(value: 1, timescale: 1)  // 1 FPS (minimal)
        config.queueDepth = 5
        
        // Enable audio capture
        config.capturesAudio = true
        config.excludesCurrentProcessAudio = false  // Include our app's audio
        
        // Set audio format (16kHz mono for STT)
        config.sampleRate = 16000
        config.channelCount = 1
        
        // DEBUG: Log configuration
        fputs("🔧 Audio config: sampleRate=\(config.sampleRate), channels=\(config.channelCount), capturesAudio=\(config.capturesAudio)\n", stderr)
        
        // Create stream
        stream = SCStream(filter: filter, configuration: config, delegate: nil)
        outputHandler = AudioOutputHandler()
        
        // Add audio output
        try stream!.addStreamOutput(outputHandler!, type: .audio, sampleHandlerQueue: audioQueue)
        
        // Start capture
        try await stream!.startCapture()
        
        fputs("✅ System audio capture started\n", stderr)
        print("{\"status\": \"ready\", \"message\": \"System audio capture active\"}")
        fflush(stdout)
    }
    
    func stop() async {
        if let stream = stream {
            try? await stream.stopCapture()
        }
        stream = nil
        outputHandler = nil
        
        fputs("✅ System audio capture stopped\n", stderr)
        print("{\"status\": \"stopped\"}")
        fflush(stdout)
    }
}

// MARK: - Main
// Remove @main attribute due to top-level code conflict

let capturer = SystemAudioCapturer()

// Handle signals
signal(SIGINT) { _ in
    Task {
        await capturer.stop()
        exit(0)
    }
}

signal(SIGTERM) { _ in
    Task {
                await capturer.stop()
                exit(0)
            }
        }
        
        // Start capture
        do {
            fputs("🎧 Starting system audio capture...\n", stderr)
            print("{\"status\": \"initializing\"}")
            fflush(stdout)
            
            try await capturer.start()
            
            // Keep process alive - use Task instead of RunLoop
            fputs("🎧 Capturing... Press Ctrl+C to stop\n", stderr)
            print("{\"status\": \"capturing\"}")
            fflush(stdout)
            
            // Keep the process running
            try await Task.sleep(nanoseconds: UInt64.max)
            
        } catch {
            fputs("❌ Error: \(error)\n", stderr)
            print("{\"error\": \"\(error.localizedDescription)\"}")
            fflush(stdout)
            exit(1)
        }
    }
}
