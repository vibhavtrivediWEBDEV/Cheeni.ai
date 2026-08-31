#!/usr/bin/swift
/**
 * Core Audio Tap Capture with Real Audio Streaming
 * 
 * Creates a Core Audio Tap + AudioDeviceIOProc to capture actual PCM audio
 * 
 * Compilation:
 *   swiftc -O -o audio_stream audio-tap-streaming.swift -framework CoreAudio -framework AudioToolbox
 * 
 * Usage:
 *   ./audio_stream <duration_seconds> <output_wav_path>
 * 
 * Example:
 *   ./audio_stream 10 /tmp/test-capture.wav
 */

import Foundation
import CoreAudio
import AudioToolbox
import AVFoundation

// MARK: - WAV File Writer
class WavWriter {
    private var fileHandle: FileHandle?
    private var dataSize: UInt32 = 0
    private let sampleRate: UInt32 = 16000
    private let bitsPerSample: UInt16 = 16
    private let numChannels: UInt16 = 1
    
    init?(path: String) {
        let header = createWavHeader(dataSize: 0)
        FileManager.default.createFile(atPath: path, contents: header, attributes: nil)
        fileHandle = FileHandle(forWritingAtPath: path)
        guard fileHandle != nil else { return nil }
    }
    
    private func createWavHeader(dataSize: UInt32) -> Data {
        var header = Data()
        
        // RIFF header
        header.append(contentsOf: "RIFF".utf8)
        let fileSize: UInt32 = 36 + dataSize
        header.append(contentsOf: withUnsafeBytes(of: fileSize.littleEndian) { Array($0) })
        header.append(contentsOf: "WAVE".utf8)
        
        // fmt chunk
        header.append(contentsOf: "fmt ".utf8)
        let fmtSize: UInt32 = 16
        header.append(contentsOf: withUnsafeBytes(of: fmtSize.littleEndian) { Array($0) })
        let audioFormat: UInt16 = 1  // PCM
        header.append(contentsOf: withUnsafeBytes(of: audioFormat.littleEndian) { Array($0) })
        header.append(contentsOf: withUnsafeBytes(of: numChannels.littleEndian) { Array($0) })
        header.append(contentsOf: withUnsafeBytes(of: sampleRate.littleEndian) { Array($0) })
        let byteRate: UInt32 = sampleRate * UInt32(numChannels) * UInt32(bitsPerSample) / 8
        header.append(contentsOf: withUnsafeBytes(of: byteRate.littleEndian) { Array($0) })
        let blockAlign: UInt16 = numChannels * bitsPerSample / 8
        header.append(contentsOf: withUnsafeBytes(of: blockAlign.littleEndian) { Array($0) })
        header.append(contentsOf: withUnsafeBytes(of: bitsPerSample.littleEndian) { Array($0) })
        
        // data chunk
        header.append(contentsOf: "data".utf8)
        header.append(contentsOf: withUnsafeBytes(of: dataSize.littleEndian) { Array($0) })
        
        return header
    }
    
    func writeFloat32Buffer(_ buffer: UnsafeMutablePointer<Float32>, count: UInt32) {
        guard let handle = fileHandle else { return }
        
        // Convert Float32 to Int16
        for i in 0..<Int(count) {
            let sample = min(max(buffer[i], -1.0), 1.0)
            let intSample = Int16(sample * 32767.0)
            let bytes = withUnsafeBytes(of: intSample.littleEndian) { Array($0) }
            handle.write(Data(bytes))
        }
        
        dataSize += UInt32(count) * 2
    }
    
    func close() {
        guard let handle = fileHandle else { return }
        
        // Update header with actual data size
        handle.seek(toFileOffset: 40)
        handle.write(withUnsafeBytes(of: dataSize.littleEndian) { Data($0) })
        
        handle.seek(toFileOffset: 4)
        let fileSize: UInt32 = 36 + dataSize
        handle.write(withUnsafeBytes(of: fileSize.littleEndian) { Data($0) })
        
        handle.closeFile()
    }
}

// MARK: - Real Audio Tap Capture with AVAudioFile
class RealAudioTapCapture {
    private var tapID: AudioObjectID = kAudioObjectUnknown
    private var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
    private var ioProcID: AudioDeviceIOProcID? = nil
    private var isCapturing = false
    private var audioFile: AVAudioFile?
    private var captureStartTime: Date?
    private var duration: TimeInterval = 10.0
    private var format: AVAudioFormat?
    private var tapFormat: AudioStreamBasicDescription?
    
    func startCapture(duration: TimeInterval, outputPath: String) -> Bool {
        guard !isCapturing else { return true }
        
        self.duration = duration
        fputs("🎧 Starting Core Audio Tap capture for \(duration)s...\n", stderr)
        
        // CLEANUP: Remove any existing aggregate devices
        var aggregateListAddress = AudioObjectPropertyAddress(
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false,
                AVLinearPCMIsNonInterleaved: false
            ])
            
            self.format = audioFile?.processingFormat
            fputs("✅ Audio file initialized: \(outputPath)\n", stderr)
        } catch {
            sendError("Failed to create audio file: \(error)")
            return false
        }
        
        // Create tap description
        // CRITICAL: For SYSTEM-WIDE audio capture, use empty process array
        let tapDescription = CATapDescription(stereoMixdownOfProcesses: [])
        tapDescription.name = "Cheeni System Audio Capture"  
        tapDescription.muteBehavior = .unmuted  // Don't mute system audio
        tapDescription.isPrivate = true  // CRITICAL: Must match aggregate device
        tapDescription.uuid = UUID()  // CRITICAL: Set UUID before creating tap
        
        fputs("🎧 Created SYSTEM-WIDE tap (empty process list)\\n", stderr)
        
        // Create tap
        var tapID: AudioObjectID = kAudioObjectUnknown
        let createResult = AudioHardwareCreateProcessTap(tapDescription, &tapID)
        
        guard createResult == noErr else {
            sendError("Failed to create tap: \(createResult). Grant Screen Recording permission!")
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
        
        let uidResult = AudioObjectGetPropertyData(tapID, &propertyAddress, 0, nil, &propertySize, &tapUID)
        
        guard uidResult == noErr else {
            sendError("Failed to get tap UID: \(uidResult)")
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        fputs("📍 Tap UID: \(tapUID)\n", stderr)
        
        // CRITICAL: Get default output device (REAL hardware device, NOT our aggregate)
        var defaultOutputDeviceID: AudioObjectID = kAudioObjectUnknown
        var defaultDeviceSize = UInt32(MemoryLayout<AudioObjectID>.size)
        var defaultDeviceAddress = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDefaultOutputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        
        let defaultDeviceResult = AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &defaultDeviceAddress, 0, nil, &defaultDeviceSize, &defaultOutputDeviceID)
        
        guard defaultDeviceResult == noErr, defaultOutputDeviceID != kAudioObjectUnknown else {
            sendError("Failed to get default output device: \(defaultDeviceResult)")
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        // Get names of all devices and find the REAL one
        var deviceNameSize = UInt32(256)
        var deviceNameBuffer = [CChar](repeating: 0, count: Int(deviceNameSize))
        var deviceNameAddress = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyDeviceName,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectGetPropertyData(defaultOutputDeviceID, &deviceNameAddress, 0, nil, &deviceNameSize, &deviceNameBuffer)
        let deviceName = String(cString: deviceNameBuffer)
        
        fputs("🔊 Checking device: \(deviceName)\n", stderr)
        
        // Skip if it's our own aggregate device
        if deviceName.contains("Cheeni") || deviceName.contains("Audio Capture") {
            fputs("⚠️ Skipping aggregate device, finding real hardware...\n", stderr)
            
            // Get all devices and find the first real one
            var devicesAddress = AudioObjectPropertyAddress(
                mSelector: kAudioHardwarePropertyDevices,
                mScope: kAudioObjectPropertyScopeGlobal,
                mElement: kAudioObjectPropertyElementMain
            )
            var devicesSize: UInt32 = 0
            AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &devicesAddress, 0, nil, &devicesSize)
            var devices = [AudioObjectID](repeating: kAudioObjectUnknown, count: Int(devicesSize) / MemoryLayout<AudioObjectID>.size)
            AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &devicesAddress, 0, nil, &devicesSize, &devices)
            
            for device in devices {
                var nameSize = UInt32(256)
                var nameBuffer = [CChar](repeating: 0, count: Int(nameSize))
                AudioObjectGetPropertyData(device, &deviceNameAddress, 0, nil, &nameSize, &nameBuffer)
                let name = String(cString: nameBuffer)
                
                // Look for built-in speakers/headphones
                if name.contains("BuiltIn") || name.contains("Speaker") || name.contains("Headphone") {
                    defaultOutputDeviceID = device
                    fputs("✅ Found real device: \(name)\n", stderr)
                    break
                }
            }
        }
        
        // Get default device UID
        var defaultDeviceUID: CFString = "" as CFString
        var defaultUIDSize = UInt32(MemoryLayout<CFString>.stride)
        var defaultUIDAddress = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyDeviceUID,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        
        let defaultUIDResult = AudioObjectGetPropertyData(defaultOutputDeviceID, &defaultUIDAddress, 0, nil, &defaultUIDSize, &defaultDeviceUID)
        
        guard defaultUIDResult == noErr else {
            sendError("Failed to get default device UID: \(defaultUIDResult)")
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        fputs("🔊 Default output device: \(defaultOutputDeviceID), UID: \(defaultDeviceUID)\n", stderr)
        
        // Create aggregate device with REAL device + TAP (AudioCap approach)
        let deviceUID = "com.cheeni.audiotap.\(UUID().uuidString)"
        let aggregateDescription: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Cheeni Audio Capture",
            kAudioAggregateDeviceUIDKey: deviceUID,
            kAudioAggregateDeviceMainSubDeviceKey: defaultDeviceUID as String,
            kAudioAggregateDeviceIsPrivateKey: true,
            kAudioAggregateDeviceIsStackedKey: false,
            kAudioAggregateDeviceTapAutoStartKey: true,  // CRITICAL: Auto-start tap
            kAudioAggregateDeviceSubDeviceListKey: [
                [
                    kAudioSubDeviceUIDKey: defaultDeviceUID as String
                ]
            ],
            kAudioAggregateDeviceTapListKey: [
                [
                    kAudioSubTapDriftCompensationKey: true,
                    kAudioSubTapUIDKey: tapDescription.uuid.uuidString  // CRITICAL: Use tap's UUID
                ]
            ]
        ]
        
        var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
        let aggregateResult = AudioHardwareCreateAggregateDevice(aggregateDescription as CFDictionary, &aggregateDeviceID)
        
        guard aggregateResult == noErr else {
            sendError("Failed to create aggregate device: \(aggregateResult)")
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        self.aggregateDeviceID = aggregateDeviceID
        fputs("✅ Aggregate device created: \(aggregateDeviceID)\n", stderr)
        
        // Check if device is alive
        var isAlive: UInt32 = 0
        var aliveSize = UInt32(MemoryLayout<UInt32>.size)
        var aliveAddress = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyDeviceIsAlive,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        let aliveResult = AudioObjectGetPropertyData(aggregateDeviceID, &aliveAddress, 0, nil, &aliveSize, &isAlive)
        fputs("🔍 Device alive check: \(aliveResult == noErr ? "✅" : "❌") (isAlive=\(isAlive))\n", stderr)
        
        // Query buffer frame size
        var bufferFrames: UInt32 = 0
        var bufferFramesSize = UInt32(MemoryLayout<UInt32>.size)
        var bufferFramesAddress = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyBufferFrameSize,
            mScope: kAudioDevicePropertyScopeOutput,
            mElement: kAudioObjectPropertyElementMain
        )
        let bufferResult = AudioObjectGetPropertyData(aggregateDeviceID, &bufferFramesAddress, 0, nil, &bufferFramesSize, &bufferFrames)
        fputs("🔍 Buffer frame size: \(bufferResult == noErr ? "✅" : "❌") (\(bufferFrames) frames)\n", stderr)
        
        // Query the actual format from the tap (OUTPUT scope!)
        var actualFormat = AudioStreamBasicDescription()
        var formatSize = UInt32(MemoryLayout<AudioStreamBasicDescription>.size)
        var formatAddress = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyStreamFormat,
            mScope: kAudioDevicePropertyScopeOutput,  // CRITICAL: Taps are OUTPUT devices!
            mElement: kAudioObjectPropertyElementMain
        )
        
        let getFormatResult = AudioObjectGetPropertyData(aggregateDeviceID, &formatAddress, 0, nil, &formatSize, &actualFormat)
        if getFormatResult == noErr {
            fputs("📋 Tap format: \(actualFormat.mSampleRate)Hz, \(actualFormat.mChannelsPerFrame)ch, formatID=\(actualFormat.mFormatID)\n", stderr)
            
            // Store the tap format
            self.tapFormat = actualFormat
            
            // Create AVAudioFormat from tap's format
            let avFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: actualFormat.mSampleRate, channels: actualFormat.mChannelsPerFrame, interleaved: true)
            
            // Initialize audio file with tap's actual format
            do {
                self.audioFile = try AVAudioFile(forWriting: URL(fileURLWithPath: outputPath), settings: avFormat!.settings)
                self.format = avFormat
                fputs("✅ Audio file initialized with tap format\n", stderr)
            } catch {
                sendError("Failed to create audio file: \(error)")
                return false
            }
        } else {
            sendError("Failed to get tap format")
            return false
        }
        
        // CRITICAL: Create IOProc to actually read audio data (use exact signature from AudioCap)
        fputs("🔵 CREATING CALLBACK BLOCK...\n", stderr)
        
        let ioProcBlock: AudioDeviceIOBlock = { [weak self] inNow, inInputData, inInputTime, outOutputData, inOutputTime in
            
            fputs("🔴 CALLBACK INVOKED!\n", stderr)
            
            guard let strongSelf = self, let file = strongSelf.audioFile else { return }
            
            // Check if we have input data
            let bufferList = inInputData.pointee
            let buffer = bufferList.mBuffers
            
            guard buffer.mDataByteSize > 0, let data = buffer.mData else {
                fputs("⚠️ No input data\n", stderr)
                return
            }
            
            fputs("🎵 Audio buffer: \(buffer.mDataByteSize) bytes, mData=\(data)\n", stderr)
            
            // Write raw Float32 data directly to file
            let floatCount = Int(buffer.mDataByteSize) / MemoryLayout<Float32>.stride
            let floats = data.assumingMemoryBound(to: Float32.self)
            
            // Create format for writing
            guard var streamDesc = strongSelf.tapFormat,
                  let format = AVAudioFormat(streamDescription: &streamDesc) else {
                fputs("⚠️ Failed to create format\n", stderr)
                return
            }
            
            // Create PCM buffer
            guard let pcmBuffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(floatCount / 2)) else {
                fputs("⚠️ Failed to create PCM buffer\n", stderr)
                return
            }
            
            pcmBuffer.frameLength = AVAudioFrameCount(floatCount / 2)
            
            // Try to write
            do {
                try file.write(from: pcmBuffer)
                fputs("✅ Wrote \(floatCount) samples\n", stderr)
            } catch {
                fputs("❌ Write failed: \(error)\n", stderr)
            }
        }
        
        // CRITICAL: Create IOProc with OUTPUT scope
        var tempPtr = UnsafeMutablePointer<AudioDeviceIOProcID?>.allocate(capacity: 1)
        tempPtr.initialize(to: nil)
        
        let createIOProc = tempPtr.withMemoryRebound(to: AudioDeviceIOProcID?.self, capacity: 1) { ptr in
            AudioDeviceCreateIOProcIDWithBlock(ptr, aggregateDeviceID, nil, ioProcBlock)
        }
        
        guard createIOProc == noErr, let createdIOProc = tempPtr.pointee else {
            sendError("Failed to create IOProc: \(createIOProc)")
            AudioHardwareDestroyAggregateDevice(aggregateDeviceID)
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        self.ioProcID = createdIOProc
        fputs("✅ IOProc created\n", stderr)
        
        // Start the device to begin capturing
        fputs("🟢 CALLING AudioDeviceStart...\n", stderr)
        let startResult = AudioDeviceStart(aggregateDeviceID, createdIOProc)
        fputs("🟢 AudioDeviceStart returned: \(startResult)\n", stderr)
        
        guard startResult == noErr else {
            sendError("Failed to start device: \(startResult)")
            AudioDeviceDestroyIOProcID(aggregateDeviceID, createdIOProc)
            AudioHardwareDestroyAggregateDevice(aggregateDeviceID)
            AudioHardwareDestroyProcessTap(tapID)
            return false
        }
        
        isCapturing = true
        captureStartTime = Date()
        
        print("{\"success\": true, \"message\": \"Capturing audio...\"}")
        fflush(stdout)
        
        fputs("🎙️ Recording started for \(duration) seconds\n", stderr)
        return true
    }
    
    func stopCapture() {
        guard isCapturing else { return }
        
        fputs("🛑 Stopping capture...\n", stderr)
        
        if let ioProc = ioProcID {
            AudioDeviceStop(aggregateDeviceID, ioProc)
            AudioDeviceDestroyIOProcID(aggregateDeviceID, ioProc)
            ioProcID = nil
        }
        
        audioFile = nil  // Close file
        format = nil
        
        if aggregateDeviceID != kAudioObjectUnknown {
            AudioHardwareDestroyAggregateDevice(aggregateDeviceID)
            aggregateDeviceID = kAudioObjectUnknown
        }
        
        if tapID != kAudioObjectUnknown {
            AudioHardwareDestroyProcessTap(tapID)
            tapID = kAudioObjectUnknown
        }
        
        isCapturing = false
        
        print("{\"status\": \"completed\", \"message\": \"Audio saved successfully\"}")
        fflush(stdout)
        
        fputs("✅ Capture complete!\n", stderr)
    }
    
    func waitUntilDone() {
        while isCapturing {
            RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.1))
            
            if let start = captureStartTime {
                let elapsed = Date().timeIntervalSince(start)
                if elapsed >= duration {
                    stopCapture()
                    break
                }
            }
        }
    }
    
    private func sendError(_ message: String) {
        fputs("❌ Error: \(message)\n", stderr)
        print("{\"error\": \"\(message)\"}")
        fflush(stdout)
    }
    
    deinit {
        stopCapture()
    }
}

// MARK: - Main Entry Point
func printUsage() {
    fputs("""
    
    🎧 Cheeni Core Audio Tap Capture
    
    Usage:
      ./audio_stream <duration_seconds> <output_path>
    
    Example:
      ./audio_stream 10 /tmp/audio.wav
    
    Requirements:
      - macOS 14.4+
      - Screen Recording permission granted
    
    """, stderr)
}

// Parse command line arguments
guard CommandLine.arguments.count >= 3 else {
    printUsage()
    print("{\"error\": \"Usage: ./audio_stream <duration> <output_path>\"}")
    exit(1)
}

guard let duration = Double(CommandLine.arguments[1]), duration > 0 else {
    print("{\"error\": \"Invalid duration\"}")
    exit(1)
}

let outputPath = CommandLine.arguments[2]
fputs("Output file: \(outputPath)\n", stderr)

let manager = RealAudioTapCapture()

// Handle signals for clean shutdown
signal(SIGINT) { _ in
    fputs("\n🛑 Interrupted, saving audio...\n", stderr)
    exit(0)
}

signal(SIGTERM) { _ in
    fputs("\n🛑 Terminated, saving audio...\n", stderr)
    exit(0)
}

// Start capture
print("{\"status\": \"starting\", \"message\": \"Initializing Core Audio Tap...\"}")
fflush(stdout)

let success = manager.startCapture(duration: duration, outputPath: outputPath)

if !success {
    fputs("❌ Failed to start capture\n", stderr)
    exit(1)
}

// Wait for capture to complete
manager.waitUntilDone()

fputs("✅ Done!\n", stderr)
exit(0)
