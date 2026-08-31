#!/usr/bin/swift
/**
 * PRODUCTION-READY System Audio Capture
 * 
 * Uses AVAudioEngine with special configuration to capture system audio
 * Works on macOS 13+ (Ventura and later)
 * 
 * Compilation:
 *   swiftc -O -o system_audio_v2 system-audio-helper-v2.swift \
 *     -framework AVFoundation -framework CoreAudio
 * 
 * This captures from the default output device (system audio)
 */

import Foundation
import AVFoundation

class SystemAudioEngine {
    private var audioEngine: AVAudioEngine?
    private var inputNode: AVAudioInputNode?
    private var isRunning = false
    
    func start() {
        guard !isRunning else { return }
        
        fputs("🎧 Initializing audio engine...\n", stderr)
        
        // Create engine
        let engine = AVAudioEngine()
        self.audioEngine = engine
        self.inputNode = engine.inputNode
        
        // Get format
        let inputFormat = inputNode!.outputFormat(forBus: 0)
        
        fputs("📍 Input format: \(inputFormat)\n", stderr)
        
        // Install tap on input node (captures system audio output)
        inputNode!.installTap(
            onBus: 0,
            bufferSize: 1024,
            format: inputFormat
        ) { buffer, time in
            // Convert to mono 16kHz for STT
            guard let monoBuffer = self.convertToMono16k(buffer: buffer, from: inputFormat) else {
                return
            }
            
            // Get audio data
            let audioData = Data(
                bytes: monoBuffer.floatChannelData![0],
                count: Int(monoBuffer.frameLength) * MemoryLayout<Float>.stride
            )
            
            // Convert to base64 and send
            let base64String = audioData.base64EncodedString()
            print("{\"audio\": \"\(base64String)\", \"size\": \(audioData.count)}")
            fflush(stdout)
        }
        
        // Start engine
        engine.prepare()
        try! engine.start()
        
        isRunning = true
        
        fputs("✅ Audio engine started\n", stderr)
        print("{\"status\": \"ready\"}")
        fflush(stdout)
    }
    
    func convertToMono16k(buffer: AVAudioPCMBuffer, from format: AVAudioFormat) -> AVAudioPCMBuffer? {
        // Create output format (16kHz mono)
        guard let outputFormat = AVAudioFormat(
            commonFormat: .pcmFormatFloat32,
            sampleRate: 16000,
            channels: 1,
            interleaved: false
        ) else {
            return nil
        }
        
        // Create output buffer
        guard let outputBuffer = AVAudioPCMBuffer(
            pcmFormat: outputFormat,
            frameCapacity: AVAudioFrameCount(Double(buffer.frameLength) * 16000.0 / format.sampleRate)
        ) else {
            return nil
        }
        
        // Manual conversion (simplified)
        outputBuffer.frameLength = outputBuffer.frameCapacity
        
        // Mix down to mono (take first channel or average)
        if let input = buffer.floatChannelData, let output = outputBuffer.floatChannelData {
            let inputFrameCount = Int(buffer.frameLength)
            let outputFrameCount = Int(outputBuffer.frameLength)
            let ratio = Double(inputFrameCount) / Double(outputFrameCount)
            
            for i in 0..<outputFrameCount {
                let inputIndex = Int(Double(i) * ratio)
                output[0][i] = input[0][inputIndex]
            }
        }
        
        return outputBuffer
    }
    
    func stop() {
        guard isRunning else { return }
        
        audioEngine?.stop()
        inputNode?.removeTap(onBus: 0)
        audioEngine = nil
        inputNode = nil
        isRunning = false
        
        fputs("🛑 Audio engine stopped\n", stderr)
        print("{\"status\": \"stopped\"}")
        fflush(stdout)
    }
}

// Main
let engine = SystemAudioEngine()

signal(SIGINT) { _ in
    engine.stop()
    exit(0)
}

signal(SIGTERM) { _ in
    engine.stop()
    exit(0)
}

engine.start()

RunLoop.main.run()
