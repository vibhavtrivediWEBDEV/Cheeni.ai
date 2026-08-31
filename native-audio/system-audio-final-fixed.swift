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
        
        // Get audio buffer
        guard let audioBufferList = sampleBuffer.audioBufferList else { 
            if bufferCount < 5 {
                fputs("❌ No audio buffer list\\n", stderr)
            }
            return 
        }
        
        // Calculate size
        let dataSize = Int(audioBufferList.pointee.mBuffers.mDataByteSize)
        guard dataSize > 0, let audioData = audioBufferList.pointee.mBuffers.mData else { 
            if bufferCount < 5 {
                fputs("❌ Empty audio buffer: size=\\(dataSize)\\n", stderr)
            }
            return 
        }
        
        // Log first few buffers
        if bufferCount <= 3 {
            fputs("📦 Audio buffer #\\(bufferCount): \\(dataSize) bytes\\n", stderr)
        }
        
        // Convert to Data and then base64
        let data = Data(bytes: audioData, count: dataSize)
        let base64String = data.base64EncodedString()
        
        // Send to stdout
        print("{\\"audio\\": \\"\\(base64String)\\", \\"size\\": \\(dataSize)}")
        fflush(stdout)
    }
    
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        fputs("❌ Stream error: \\(error)\\n", stderr)
        print("{\\"error\\": \\"\\(error.localizedDescription)\\"}")
        fflush(stdout)
    }
}

// MARK: - System Audio Capturer
class SystemAudioCapturer {
    private var stream: SCStream?
    private var outputHandler: AudioOutputHandler?
    private let audioQueue = DispatchQueue(label: "com.cheeni.audio", qos: .userInteractive)
    
    func start() async throws {
        fputs("🎧 Requesting permission...\\n", stderr)
        
        guard let content = try? await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false) else {
            throw NSError(domain: "SystemAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: "Permission denied"])
        }
        
        guard let display = content.displays.first else {
            throw NSError(domain: "SystemAudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "No display"])
        }
        
        fputs("✅ Permission granted\\n", stderr)
        
        let filter = SCContentFilter(display: display, excludingWindows: [])
        
        let config = SCStreamConfiguration()
        config.width = 2
        config.height = 2
        config.minimumFrameInterval = CMTime(value: 1, timescale: 1)
        config.queueDepth = 5
        
        config.capturesAudio = true
        config.excludesCurrentProcessAudio = false
        config.sampleRate = 16000
        config.channelCount = 1
        
        fputs("🔧 Config: \\(config.sampleRate)Hz, \\(config.channelCount)ch\\n", stderr)
        
        stream = SCStream(filter: filter, configuration: config, delegate: nil)
        outputHandler = AudioOutputHandler()
        
        try stream!.addStreamOutput(outputHandler!, type: .audio, sampleHandlerQueue: audioQueue)
        
        try await stream!.startCapture()
        
        fputs("✅ ScreenCaptureKit started\\n", stderr)
        print("{\\"status\\": \\"ready\\"}")
        fflush(stdout)
    }
    
    func stop() async {
        if let stream = stream {
            try? await stream.stopCapture()
        }
        stream = nil
        outputHandler = nil
        
        fputs("✅ Stopped\\n", stderr)
        print("{\\"status\\": \\"stopped\\"}")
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
        fputs("🎧 Starting...\\n", stderr)
        try await capturer.start()
        fputs("🎧 Running...\\n", stderr)
        try await Task.sleep(nanoseconds: UInt64.max)
    } catch {
        fputs("❌ Error: \\(error)\\n", stderr)
        print("{\\"error\\": \\"\(error.localizedDescription)\\"}")
        fflush(stdout)
        exit(1)
    }
}

RunLoop.main.run()
