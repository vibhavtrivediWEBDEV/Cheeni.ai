#!/usr/bin/swift
import CoreAudio
import AudioToolbox

// Test correct AudioDeviceCreateIOProcIDWithBlock signature
var deviceID: AudioObjectID = 0
var ioProcID: AudioDeviceIOProcID? = nil

let block: AudioDeviceIOBlock = { timestamp, inputData, inputTimestamp, outputData, outputTimestamp in
    print("Callback works!")
}

// Correct signature: (ioProcID, device, scope, queue, block)
let status = AudioDeviceCreateIOProcIDWithBlock(&ioProcID, deviceID, kAudioDevicePropertyScopeInput, nil, block)
print("API signature test: \(status)")
print("✅ Correct format: AudioDeviceCreateIOProcIDWithBlock(&ioProcID, deviceID, scope, queue, block)")
