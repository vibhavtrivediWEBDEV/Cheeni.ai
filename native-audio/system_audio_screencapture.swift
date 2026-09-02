#!/usr/bin/swift
import Foundation
import ScreenCaptureKit
import AVFoundation

// MARK: - Audio Stream Output Handler
class AudioOutputHandler: NSObject, SCStreamOutput {
    var bufferCount = 0
    
    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio else { return }
        
        bufferCount += 1
        
        // Get audio buffer from CMSampleBuffer
        guard let blockBuffer = CMSampleBufferGetDataBuffer(sampleBuffer) else {
            if bufferCount < 5 {
                fputs("❌ No block buffer\n", stderr)
            }
            return
        }
        
        // Get buffer size
        let dataSize = CMBlockBufferGetDataLength(blockBuffer)
        guard dataSize > 0 else {
            if bufferCount < 5 {
                fputs("❌ Empty buffer\n", stderr)
            }
            return
        }
        
        // Allocate Float32 buffer (ScreenCaptureKit outputs Float32)
        let floatCount = dataSize / MemoryLayout<Float>.size
        var floatData = [Float](repeating: 0, count: floatCount)
        
        // Copy Float32 samples
        _ = floatData.withUnsafeMutableBytes { bytes in
            CMBlockBufferCopyDataBytes(blockBuffer, atOffset: 0, dataLength: dataSize, destination: bytes.baseAddress!)
        }
        
        // Convert Float32 to Int16 (Whisper expects Int16 PCM)
        var int16Data = [Int16](repeating: 0, count: floatCount)
        for i in 0..<floatCount {
            let sample = floatData[i]
            // Clamp to [-1.0, 1.0] range and scale to Int16
            let clamped = max(-1.0, min(1.0, sample))
            int16Data[i] = Int16(clamped * 32767.0)
        }
        
        // Convert Int16 array to Data
        let audioData = Data(bytes: int16Data, count: int16Data.count * MemoryLayout<Int16>.size)
        
        // Log first few buffers
        if bufferCount <= 3 {
            fputs("📦 Audio buffer #\(bufferCount): \(audioData.count) bytes (converted from Float32)\n", stderr)
        }
        
        // Convert to base64
        let base64String = audioData.base64EncodedString()
        
        // Send to stdout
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
    private let audioQueue = DispatchQueue(label: "co.in.hypervision.smartyai.audio", qos: .userInteractive)
    
    func start() async throws {
        fputs("🎧 Requesting Screen Recording permission...\n", stderr)
        
        guard let content = try? await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false) else {
            throw NSError(domain: "SystemAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: "Permission denied"])
        }
        
        guard let display = content.displays.first else {
            throw NSError(domain: "SystemAudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "No display"])
        }
        
        fputs("✅ Permission granted\n", stderr)
        fputs("📺 Found \(content.windows.count) windows\n", stderr)
        
        // Find YouTube/browser windows with audio
        let browserWindows = content.windows.filter { window in
            let title = window.title?.lowercased() ?? ""
            return title.contains("youtube") || title.contains("spotify") || title.contains("music")
        }
        
        fputs("🎵 Found \(browserWindows.count) audio windows\n", stderr)
        
        // Use display filter and exclude the assistant's own window.
        let smartyAIWindow = content.windows.first { window in
            window.owningApplication?.applicationName.contains("SmartyAI") ?? false
        }
        
        var excluding: [SCWindow] = []
        if let smartyAI = smartyAIWindow {
            excluding.append(smartyAI)
            fputs("🚫 Excluding SmartyAI window\n", stderr)
        }
        
        // CAPTURE ALL AUDIO FROM DISPLAY (works!)
        let filter = SCContentFilter(display: display, excludingWindows: excluding)
        
        let config = SCStreamConfiguration()
        config.width = 2
        config.height = 2
        config.minimumFrameInterval = CMTime(value: 1, timescale: 1)
        config.queueDepth = 5
        
        config.capturesAudio = true
        config.excludesCurrentProcessAudio = false
        config.sampleRate = 48000  // Match system audio default rate (like BlackHole)
        config.channelCount = 1
        
        fputs("🔧 Audio config: \(config.sampleRate)Hz, \(config.channelCount)ch\n", stderr)
        
        stream = SCStream(filter: filter, configuration: config, delegate: nil)
        outputHandler = AudioOutputHandler()
        
        try stream!.addStreamOutput(outputHandler!, type: .audio, sampleHandlerQueue: audioQueue)
        
        try await stream!.startCapture()
        
        fputs("✅ ScreenCaptureKit audio capture started\n", stderr)
        print("{\"status\": \"ready\"}")
        fflush(stdout)
    }
    
    func stop() async {
        if let stream = stream {
            try? await stream.stopCapture()
        }
        stream = nil
        outputHandler = nil
        
        fputs("✅ Audio capture stopped\n", stderr)
        print("{\"status\": \"stopped\"}")
        fflush(stdout)
    }
}

// Main
let capturer = SystemAudioCapturer()

signal(SIGINT) { _ in
    Task {
        await capturer.stop()
        exit(0)
    }
}

Task {
    do {
        fputs("🎧 Starting system audio capture...\n", stderr)
        try await capturer.start()
        fputs("🎧 Capturing audio... Press Ctrl+C to stop\n", stderr)
        try await Task.sleep(nanoseconds: UInt64.max)
    } catch {
        fputs("❌ Error: \(error)\n", stderr)
        print("{\"error\": \"\(error.localizedDescription)\"}")
        fflush(stdout)
        exit(1)
    }
}

RunLoop.main.run()
