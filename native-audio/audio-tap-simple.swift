#!/usr/bin/swift
import Foundation
import CoreAudio
import AudioToolbox

class AudioCapture {
    private var tapID: AudioObjectID = kAudioObjectUnknown
    private var aggregateDeviceID: AudioObjectID = kAudioObjectUnknown
    private var ioProcID: AudioDeviceIOProcID?
    private var outputFile: FileHandle?
    
    func capture(duration: TimeInterval) -> Bool {
        // 1. Create tap
        fputs("Creating tap...\n", stderr)
        let tapDesc = CATapDescription()
        tapDesc.name = "Cheeni Capture"
        tapDesc.isMixdown = true
        tapDesc.isMono = false
        
        var tap: AudioObjectID = kAudioObjectUnknown
        guard AudioHardwareCreateProcessTap(tapDesc, &tap) == noErr else {
            fputs("❌ Failed to create tap\n", stderr)
            return false
        }
        tapID = tap
        fputs("✅ Tap created: \(tap)\n", stderr)
        
        // 2. Get default output device
        var defaultDevice: AudioObjectID = kAudioObjectUnknown
        var size = UInt32(MemoryLayout<AudioObjectID>.size)
        var addr = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDefaultOutputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &defaultDevice)
        fputs("✅ Default device: \(defaultDevice)\n", stderr)
        
        // 3. Get UIDs
        var tapUID: CFString = "" as CFString
        var uidSize = UInt32(MemoryLayout<CFString>.stride)
        var uidAddr = AudioObjectPropertyAddress(
            mSelector: kAudioTapPropertyUID,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectGetPropertyData(tap, &uidAddr, 0, nil, &uidSize, &tapUID)
        
        var devUID: CFString = "" as CFString
        AudioObjectGetPropertyData(defaultDevice, &uidAddr, 0, nil, &uidSize, &devUID)
        fputs("✅ Tap UID: \(tapUID)\n", stderr)
        fputs("✅ Device UID: \(devUID)\n", stderr)
        
        // 4. Create aggregate device
        let aggDesc: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Cheeni Audio",
            kAudioAggregateDeviceUIDKey: "cheeni.\(UUID().uuidString)",
            kAudioAggregateDeviceSubDeviceListKey: [
                [kAudioSubDeviceUIDKey: devUID as String, kAudioSubDeviceNameKey: "Output"],
                [kAudioSubDeviceUIDKey: tapUID as String, kAudioSubDeviceNameKey: "Tap"]
            ]
        ]
        
        var agg: AudioObjectID = kAudioObjectUnknown
        let createResult = AudioHardwareCreateAggregateDevice(aggDesc as CFDictionary, &agg)
        guard createResult == noErr else {
            fputs("❌ Failed to create aggregate: \(createResult)\n", stderr)
            AudioHardwareDestroyProcessTap(tap)
            return false
        }
        aggregateDeviceID = agg
        fputs("✅ Aggregate device: \(agg)\n", stderr)
        
        // 5. Create and start IOProc
        var bufferCount = 0
        var bytesWritten: UInt64 = 0
        
        let block: AudioDeviceIOBlock = { (_, inputData, _, _, _) in
            let buffer = inputData.pointee.mBuffers
            if let data = buffer.mData, buffer.mDataByteSize > 0 {
                bufferCount += 1
                bytesWritten += UInt64(buffer.mDataByteSize)
                fputs("🎵 Buffer #\(bufferCount): \(buffer.mDataByteSize) bytes (total: \(bytesWritten))\n", stderr)
            }
        }
        
        var procID: AudioDeviceIOProcID?
        let tempPtr = UnsafeMutablePointer<AudioDeviceIOProcID?>.allocate(capacity: 1)
        tempPtr.initialize(to: nil)
        
        let status = tempPtr.withMemoryRebound(to: AudioDeviceIOProcID?.self, capacity: 1) { ptr in
            AudioDeviceCreateIOProcIDWithBlock(ptr, agg, nil, block)
        }
        
        guard status == noErr, let proc = tempPtr.pointee else {
            fputs("❌ Failed to create IOProc\n", stderr)
            AudioHardwareDestroyAggregateDevice(agg)
            AudioHardwareDestroyProcessTap(tap)
            return false
        }
        ioProcID = proc
        fputs("✅ IOProc created\n", stderr)
        
        guard AudioDeviceStart(agg, proc) == noErr else {
            fputs("❌ Failed to start device\n", stderr)
            AudioDeviceDestroyIOProcID(agg, proc)
            AudioHardwareDestroyAggregateDevice(agg)
            AudioHardwareDestroyProcessTap(tap)
            return false
        }
        fputs("✅ Device started - capturing for \(duration)s...\n", stderr)
        
        // 6. Run loop
        let start = Date()
        while Date().timeIntervalSince(start) < duration {
            RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.1))
        }
        
        // 7. Cleanup
        fputs("\n🛑 Stopping capture...\n", stderr)
        AudioDeviceStop(agg, proc)
        AudioDeviceDestroyIOProcID(agg, proc)
        AudioHardwareDestroyAggregateDevice(agg)
        AudioHardwareDestroyProcessTap(tap)
        fputs("✅ Total buffers: \(bufferCount), Total bytes: \(bytesWritten)\n", stderr)
        
        return true
    }
}

let argc = CommandLine.arguments.count
guard argc >= 2, let duration = Double(CommandLine.arguments[1]) else {
    fputs("Usage: ./capture <seconds>\n", stderr)
    exit(1)
}

print("{\"capturing\": true, \"duration\": \(duration)}")
fflush(stdout)

let capture = AudioCapture()
capture.capture(duration: duration)

print("{\"success\": true}")
