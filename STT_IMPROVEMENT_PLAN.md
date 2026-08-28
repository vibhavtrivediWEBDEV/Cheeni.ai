# 🎯 STT Improvement Plan - Replace Web Speech API

## ⚠️ Current Problem

**Issue:** `webkitSpeechRecognition` returns `network` errors in Electron/macOS  
**Root Cause:** Depends on Google's online speech service  
**Reliability:** 60-80% in Electron (vs 95%+ in Chrome)

---

## 🎯 Recommended Solution: Whisper STT

### Architecture Flow

```
┌──────────────────────┐
│  🎙 Microphone       │
│  (MediaRecorder)     │
└─────────┬────────────┘
          │
          ↓
┌──────────────────────┐
│  Audio Stream        │
│  (WebM/WAV)          │
└─────────┬────────────┘
          │
          ↓
┌──────────────────────┐
│  Audio Blob          │
│  (Base64 encoded)    │
└─────────┬────────────┘
          │
          ↓
┌──────────────────────┐
│  Whisper API         │  ← Local or Cloud
│  • OpenAI Whisper    │
│  • Whisper.cpp       │
│  • WhisperKit        │
│  • Other STT service │
└─────────┬────────────┘
          │
          ↓
┌──────────────────────┐
│  Transcript          │
│  "open my calendar"  │
└─────────┬────────────┘
          │
          ↓
┌──────────────────────┐
│  sendToGLM()         │  ← Your existing logic
└─────────┬────────────┘
          │
          ↓
┌──────────────────────┐
│  GLM-5 Response      │
└──────────────────────┘
```

---

## 📋 Implementation Steps

### Option 1: OpenAI Whisper API (Cloud)

**Pros:**
- ✅ Highest accuracy (99%+)
- ✅ Easy setup
- ✅ Supports 99+ languages

**Cons:**
- ❌ Requires API key
- ❌ Costs $0.006/minute
- ❌ Internet required

**Implementation:**

```javascript
// public/whisper-stt.js
class WhisperSTT {
    constructor(apiKey) {
        this.apiKey = apiKey;
        this.mediaRecorder = null;
        this.audioChunks = [];
    }

    async startRecording() {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.mediaRecorder = new MediaRecorder(stream);
        
        this.mediaRecorder.ondataavailable = (event) => {
            this.audioChunks.push(event.data);
        };

        this.mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
            const transcript = await this.transcribe(audioBlob);
            if (transcript) {
                sendToGLM(transcript);
            }
        };

        this.audioChunks = [];
        this.mediaRecorder.start();
    }

    stopRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
    }

    async transcribe(audioBlob) {
        const formData = new FormData();
        formData.append('file', audioBlob, 'audio.webm');
        formData.append('model', 'whisper-1');

        try {
            const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`
                },
                body: formData
            });

            const data = await response.json();
            return data.text;
        } catch (error) {
            console.error('Whisper STT error:', error);
            return null;
        }
    }
}
```

**Update IPC Handler (preload.js):**

```javascript
whisperSTT: {
    start: async () => {
        // Start recording in renderer
    },
    stop: async () => {
        // Stop recording and send audio to main process
        // Main process calls OpenAI Whisper API (secure)
        // Return transcript to renderer
    }
}
```

---

### Option 2: Whisper.cpp (Local - FREE)

**Pros:**
- ✅ Free (no API costs)
- ✅ Offline capability
- ✅ Privacy (no data leaves device)
- ✅ Low latency

**Cons:**
- ❌ Requires installation
- ❌ Requires more setup
- ❌ Uses local CPU/GPU

**Implementation:**

1. Install whisper.cpp:

```bash
# macOS
brew install whisper-cpp

# Or build from source
git clone https://github.com/ggerganov/whisper.cpp
cd whisper.cpp
make
```

2. Download model:

```bash
# Download base model (~74MB)
./models/download-ggml-model.sh base.en
```

3. Main process handler (main.js):

```javascript
const { spawn } = require('child_process');
const path = require('path');

ipcMain.handle('whisper-transcribe', async (event, audioBuffer) => {
    return new Promise((resolve, reject) => {
        const whisperPath = '/usr/local/bin/whisper-cpp';
        const modelPath = path.join(__dirname, 'whisper-models', 'ggml-base.en.bin');
        
        // Write audio to temp file
        const tempFile = `/tmp/cheeni-audio-${Date.now()}.wav`;
        require('fs').writeFileSync(tempFile, Buffer.from(audioBuffer));
        
        // Call whisper.cpp
        const whisper = spawn(whisperPath, [
            '-m', modelPath,
            '-f', tempFile,
            '--output-txt'
        ]);
        
        let transcript = '';
        
        whisper.stdout.on('data', (data) => {
            transcript += data.toString();
        });
        
        whisper.on('close', (code) => {
            // Cleanup temp file
            require('fs').unlinkSync(tempFile);
            
            if (code === 0) {
                resolve({ success: true, transcript: transcript.trim() });
            } else {
                reject(new Error('Whisper transcription failed'));
            }
        });
    });
});
```

---

### Option 3: WhisperKit (macOS Native - FREE)

**Pros:**
- ✅ Optimized for Apple Silicon
- ✅ Uses Neural Engine (fast)
- ✅ Free
- ✅ Offline

**Cons:**
- ❌ macOS only
- ❌ Requires Swift integration

**Implementation:**

```swift
// whisperkit-wrapper.swift (compile as executable)
import WhisperKit
import Foundation

let whisperKit = try WhisperKit()
let audioPath = CommandLine.arguments[1]
let transcript = try await whisperKit.transcribe(audioPath: audioPath)
print(transcript.text)
```

```javascript
// main.js
const { exec } = require('child_process');

ipcMain.handle('whisper-transcribe', async (event, audioBuffer) => {
    const tempFile = `/tmp/cheeni-audio-${Date.now()}.wav`;
    require('fs').writeFileSync(tempFile, Buffer.from(audioBuffer));
    
    return new Promise((resolve, reject) => {
        exec(`/usr/local/bin/whisperkit-wrapper ${tempFile}`, (error, stdout, stderr) => {
            require('fs').unlinkSync(tempFile);
            
            if (error) {
                reject(error);
            } else {
                resolve({ success: true, transcript: stdout.trim() });
            }
        });
    });
});
```

---

## 🔄 Migration Path

### Phase 1: Keep Current (Done ✅)
- ✅ Web Speech API with improved error handling
- ✅ `continuous: false` to prevent endless restart loops
- ✅ Better error messages about Electron limitation
- ✅ Text input fallback
- ✅ CSP updated to `connect-src 'self' https:`

### Phase 2: Hybrid Approach (Recommended)
- ⏳ Add Whisper API support
- ⏳ Keep Web Speech API as fallback
- ⏳ Let user choose in settings
- ⏳ Auto-switch if network errors > 2

### Phase 3: Production Ready
- ⏳ Remove Web Speech API entirely
- ⏳ Use Whisper only (local or cloud)
- ⏳ Implement push-to-talk or VAD (Voice Activity Detection)
- ⏳ Add audio buffering for streaming transcription

---

## 🎯 Expected Improvements

| Feature | Web Speech API | Whisper (Cloud) | Whisper (Local) |
|---------|----------------|-----------------|------------------|
| **Accuracy** | 60-80% | 99%+ | 95%+ |
| **Latency** | <1s | 2-5s | 1-3s |
| **Reliability** | ⚠️ Network dependent | ✅ 99.9% uptime | ✅ Always available |
| **Cost** | Free | $0.006/min | Free |
| **Privacy** | ❌ Google servers | ❌ OpenAI servers | ✅ On-device |
| **Languages** | Limited | 99+ | Multiple |
| **Electron Compatibility** | ⚠️ Issues | ✅ Perfect | ✅ Perfect |

---

## 📊 Current Status

### What's Fixed (Today)
✅ Changed `continuous: false`  
✅ Improved `onend` handler  
✅ Better error messaging  
✅ Added `connect-src` to CSP  
✅ Prevents infinite restart loops  

### What's Still Limited
⚠️ Web Speech API unreliable in Electron  
⚠️ Requires Google servers  
⚠️ Network errors expected  
⚠️ Accuracy ~70%  

### Recommended Next Step
🎯 **Implement Whisper STT** for production reliability  
📚 Architecture: `Microphone → MediaRecorder → Audio Blob → Whisper → Transcript → sendToGLM()`  

---

## 💡 Quick Start Recommendation

**For Development (Keep Current):**
- Use current Web Speech implementation
- Accept network errors as expected behavior
- Rely on text input fallback

**For Production (Implement Whisper):**
1. Start with **OpenAI Whisper API** (easiest)
2. Add **Whisper.cpp** for free local version
3. Keep text input as always-available fallback

---

**Status:** ✅ Web Speech API patched for better error handling  
**Recommendation:** 🎯 Replace with Whisper for production  
**Date:** 2026-08-28  
**Priority:** High - Production reliability  
