import CoreAudio
import AudioToolbox

var deviceID: AudioObjectID = 0
var ioProcID: AudioDeviceIOProcID? = nil

let block: AudioDeviceIOBlock = { _, _, _, _, _ in }

// Try different parameter orders
print("Testing parameter order...")

// Try 1: deviceID first
// AudioDeviceCreateIOProcIDWithBlock(deviceID, &ioProcID, scope, queue, block)
