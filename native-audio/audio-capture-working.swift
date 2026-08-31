#!/usr/bin/swift
import Foundation
import ScreenCaptureKit
import AVFoundation

class AudioHandler: NSObject, SCStreamOutput {
    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio else { return }

        // Get audio data from sample buffer
        let blockBuffer = CMSampleBufferGetDataBuffer(sampleBuffer)!
        let length = CMBlockBufferGetDataLength(blockBuffer)
        var data = Data(count: length)
        data.withUnsafeMutableBytes { (ptr: UnsafeMutableRawBufferPointer) in
            CMBlockBufferCopyDataBytes(blockBuffer, atOffset: 0, dataLength: length, destination: ptr.baseAddress!)
        }

        // Send as base64
        let base64 = data.base64EncodedString()
        print("{\"audio\": \"\(base64)\", \"size\": \(length)}")
        fflush(stdout)
    }
}

class Capturer {
    var stream: SCStream?

    func start() async throws {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
        guard let display = content.displays.first else { return }

        let filter = SCContentFilter(display: display, excludingWindows: [])
        let config = SCStreamConfiguration()
        config.width = 2
        config.height = 2
        config.capturesAudio = true
        config.sampleRate = 16000
        config.channelCount = 1

        stream = SCStream(filter: filter, configuration: config, delegate: nil)
        try stream!.addStreamOutput(AudioHandler(), type: .audio, sampleHandlerQueue: DispatchQueue.main)
        try await stream!.startCapture()

        fputs("✅ System audio capture started\n", stderr)
        print("{\"status\": \"ready\"}")
        fflush(stdout)
    }

    func stop() async {
        try? await stream?.stopCapture()
        print("{\"status\": \"stopped\"}")
        fflush(stdout)
    }
}

let capturer = Capturer()

signal(SIGINT) { _ in
    Task {
        await capturer.stop()
        exit(0)
    }
}

Task {
    do {
        fputs("🎧 Starting audio capture...\n", stderr)
        try await capturer.start()
        fputs("🎧 Capturing audio... Press Ctrl+C to stop\n", stderr)
        RunLoop.main.run()
    } catch {
        fputs("❌ Error: \(error)\n", stderr)
        print("{\"error\": \"\(error.localizedDescription)\"}")
        fflush(stdout)
        exit(1)
    }
}

RunLoop.main.run()
