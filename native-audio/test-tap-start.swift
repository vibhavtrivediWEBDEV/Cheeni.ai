#!/usr/bin/swift
import Foundation
import CoreAudio
import AudioToolbox

print("🧪 TESTING TAP ACTIVATION\n")

// 1. Create tap
let tapDesc = CATapDescription()
tapDesc.name = "Test Capture"
tapDesc.uuid = UUID()
tapDesc.isMixdown = true
tapDesc.isMono = false
tapDesc.isPrivate = true

var tapID: AudioObjectID = kAudioObjectUnknown
guard AudioHardwareCreateProcessTap(tapDesc, &tapID) == noErr else {
    print("❌ Failed to create tap")
    exit(1)
}
print("✅ Tap created: \(tapID)")
print("   UUID: \(tapDesc.uuid.uuidString)")

// 2. Get MacBook Air Speakers device
var defaultDevice: AudioObjectID = kAudioObjectUnknown
var size = UInt32(MemoryLayout<AudioObjectID>.size)
var addr = AudioObjectPropertyAddress(
    mSelector: kAudioHardwarePropertyDefaultOutputDevice,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
)
AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &defaultDevice)
print("✅ Output device: \(defaultDevice)")

// 3. Check tap properties
print("\n📋 TAP PROPERTIES:")

// Check if tap is running
var isRunning: UInt32 = 0
var runningSize = UInt32(MemoryLayout<UInt32>.size)
var runningAddr = AudioObjectPropertyAddress(
    mSelector: kAudioTapPropertyIsRunning,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
)
if AudioObjectGetPropertyData(tapID, &runningAddr, 0, nil, &runningSize, &isRunning) == noErr {
    print("   Is Running: \(isRunning == 1)")
}

// Check tap format
var format = AudioStreamBasicDescription()
var formatSize = UInt32(MemoryLayout<AudioStreamBasicDescription>.size)
var formatAddr = AudioObjectPropertyAddress(
    mSelector: kAudioTapPropertyFormat,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
)
if AudioObjectGetPropertyData(tapID, &formatAddr, 0, nil, &formatSize, &format) == noErr {
    print("   Format: \(format.mSampleRate)Hz, \(format.mChannelsPerFrame)ch")
}

// 4. Create aggregate device
let agg: [String: Any] = [
    kAudioAggregateDeviceNameKey: "Test Agg",
    kAudioAggregateDeviceUIDKey: "test.\(UUID().uuidString)",
    kAudioAggregateDeviceIsPrivateKey: true,
    kAudioAggregateDeviceIsStackedKey: false,
    kAudioAggregateDeviceTapAutoStartKey: true,
    kAudioAggregateDeviceSubDeviceListKey: [
        ["UNKNOWN_KEY": "BuiltInSpeakerDevice"]  // Try without explicit UID
    ],
    kAudioAggregateDeviceTapListKey: [
        [
            kAudioSubTapUIDKey: tapDesc.uuid.uuidString,
            kAudioSubTapDriftCompensationKey: true
        ]
    ]
]

var aggID: AudioObjectID = kAudioObjectUnknown
let createResult = AudioHardwareCreateAggregateDevice(agg as CFDictionary, &aggID)
print("\n✅ Aggregate created: \(aggID), result: \(createResult)")

// 5. Check if aggregate is alive
var isAlive: UInt32 = 0
var aliveSize = UInt32(MemoryLayout<UInt32>.size)
var aliveAddr = AudioObjectPropertyAddress(
    mSelector: kAudioDevicePropertyDeviceIsAlive,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
)
AudioObjectGetPropertyData(aggID, &aliveAddr, 0, nil, &aliveSize, &isAlive)
print("   Is Alive: \(isAlive == 1)")

// 6. Create callback
var bufferCount = 0
let block: AudioDeviceIOBlock = { (_, inputData, _, _, _) in
    bufferCount += 1
    let buf = inputData.pointee.mBuffers
    fputs("🎵 Buffer #\(bufferCount): \(buf.mDataByteSize) bytes\n", stderr)
}

var procID: AudioDeviceIOProcID?
withUnsafeMutablePointer(to: &procID) { ptr in
    AudioDeviceCreateIOProcIDWithBlock(ptr, aggID, nil, block)
}

print("\n🎙️ Starting capture for 5s...")
guard let proc = procID else {
    print("❌ Failed to create IOProc")
    exit(1)
}

let startResult = AudioDeviceStart(aggID, proc)
print("   AudioDeviceStart result: \(startResult)")

if startResult == noErr {
    sleep(5)
    
    AudioDeviceStop(aggID, proc)
    print("\n✅ Captured \(bufferCount) buffers")
} else {
    print("❌ Failed to start: \(startResult)")
    let errorName = NSFileTypeForHFSTypeCode(OSType(startResult))
    print("   Error: \(errorName)")
}

AudioDeviceDestroyIOProcID(aggID, proc)
AudioHardwareDestroyAggregateDevice(aggID)
AudioHardwareDestroyProcessTap(tapID)

print("🧹 Cleanup complete")
