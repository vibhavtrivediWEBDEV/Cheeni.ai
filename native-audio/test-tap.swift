#!/usr/bin/swift
import Foundation
import CoreAudio
import AudioToolbox

// HARDCODED: Use BuiltInSpeakerDevice UID directly
let tapDesc = CATapDescription()
tapDesc.name = "Test Capture"
tapDesc.uuid = UUID()
tapDesc.isMixdown = true
tapDesc.isMono = false

var tapID: AudioObjectID = kAudioObjectUnknown
guard AudioHardwareCreateProcessTap(tapDesc, &tapID) == noErr else {
    print("Failed to create tap")
    exit(1)
}

print("✅ Tap created: \(tapID)")

// Use the tap's UUID
let tapUUID = tapDesc.uuid.uuidString
print("📍 Tap UUID: \(tapUUID)")

// Create aggregate with BUILT-IN speaker (hardcoded UID)
let agg: [String: Any] = [
    kAudioAggregateDeviceNameKey: "Test Agg",
    kAudioAggregateDeviceUIDKey: "test.\(UUID().uuidString)",
    kAudioAggregateDeviceIsPrivateKey: true,
    kAudioAggregateDeviceTapAutoStartKey: true,
    kAudioAggregateDeviceSubDeviceListKey: [
        [kAudioSubDeviceUIDKey: "BuiltInSpeakerDevice"]
    ],
    kAudioAggregateDeviceTapListKey: [
        [kAudioSubTapUIDKey: tapUUID]
    ]
]

var aggID: AudioObjectID = kAudioObjectUnknown
guard AudioHardwareCreateAggregateDevice(agg as CFDictionary, &aggID) == noErr else {
    print("Failed to create aggregate")
    exit(1)
}

print("✅ Aggregate: \(aggID)")

// Create callback
var count = 0
let block: AudioDeviceIOBlock = { (_, inputData, _, _, _) in
    let buf = inputData.pointee.mBuffers
    if buf.mDataByteSize > 0 {
        count += 1
        fputs("🎵 Buffer #\(count): \(buf.mDataByteSize) bytes\n", stderr)
    }
}

var procID: AudioDeviceIOProcID?
let tempPtr = UnsafeMutablePointer<AudioDeviceIOProcID?>.allocate(capacity: 1)
tempPtr.initialize(to: nil)

let status = tempPtr.withMemoryRebound(to: AudioDeviceIOProcID?.self, capacity: 1) { ptr in
    AudioDeviceCreateIOProcIDWithBlock(ptr, aggID, nil, block)
}

guard status == noErr, let proc = tempPtr.pointee else {
    print("Failed to create IOProc")
    exit(1)
}

print("✅ IOProc created")

guard AudioDeviceStart(aggID, proc) == noErr else {
    print("Failed to start")
    exit(1)
}

print("🎙️ Capturing for 5s...")
sleep(5)

AudioDeviceStop(aggID, proc)
AudioDeviceDestroyIOProcID(aggID, proc)
AudioHardwareDestroyAggregateDevice(aggID)
AudioHardwareDestroyProcessTap(tapID)

print("✅ Capture complete - \(count) buffers")
