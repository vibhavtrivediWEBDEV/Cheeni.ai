# Native Audio Capture

Core Audio Tap implementation for capturing system audio on macOS without BlackHole.

## Requirements

- **macOS 14.2** or later
- **Xcode Command Line Tools**: `xcode-select --install`
- **Node.js** 16+ 

## Installation

```bash
cd native-audio
npm install
```

## Usage

```javascript
const NativeAudioCapture = require('native-audio-capture');

const capture = new NativeAudioCapture.NativeAudioCapture();

// Start capturing system audio
capture.startCapture([], (audioBuffer) => {
  // audioBuffer is a Node.js Buffer containing PCM audio
  console.log('Received audio chunk:', audioBuffer.length, 'bytes');
  
  // Send to STT engine (Whisper, etc.)
});

// Stop capturing
setTimeout(() => {
  capture.stopCapture();
}, 10000);
```

## Capturing Specific Processes

```javascript
// Only capture Zoom and Google Meet
capture.startCapture(['Zoom', 'Google Chrome'], (audioBuffer) => {
  // Process audio...
});
```

## How It Works

1. **Core Audio Tap**: Creates a native system audio tap
2. **Aggregate Device**: Creates virtual audio device with tap as input
3. **Audio Queue**: Reads PCM audio buffers from device
4. **Callback**: Streams audio buffers to JavaScript

## Advantages vs BlackHole

| Feature | Core Audio Tap | BlackHole |
|---------|---------------|-----------|
| Installation | Built-in (macOS 14.2+) | Manual download |
| User Setup | Just allow permission | Configure Audio MIDI |
| Process Specific | ✅ Yes | ❌ No |
| Setup Time | 1 second | 5-10 minutes |
| User Friction | Zero | High |

## Permissions Required

Add to your `Info.plist`:

```xml
<key>NSAudioCaptureUsageDescription</key>
<string>Meeting Assistant captures system audio for transcription</string>
```

User will see a system prompt on first use.

## Development

To rebuild after code changes:

```bash
node-gyp rebuild
```

## Architecture

```
Electron (JS)
    ↓ IPC
NativeAddon (C++)
    ↓ Obj-C Bridge
AudioCaptureBridge (Swift)
    ↓
AudioCaptureManager (Swift)
    ↓
Core Audio APIs:
- AudioHardwareCreateProcessTap
- AudioHardwareCreateAggregateDevice
- AudioQueue
```

## Testing

```bash
npm test
```

## License

MIT
