# 🎤🔊 System Speech Integration - STT + TTS

## ✅ Implementation Complete

### What Was Added

**1. Speech-to-Text (STT) - Input**
- Uses browser's `SpeechRecognition` API
- Converts your speech to text
- Automatically sends to GLM-5
- Works with system microphone

**2. Text-to-Speech (TTS) - Output** 
- Uses browser's `speechSynthesis` API
- Speaks GLM-5 responses aloud
- Toggle button: 🔊 TTS ON / 🔇 TTS OFF
- Uses system default voice

---

## 🎯 How It Works

### Complete Flow

```
┌──────────────────────┐
│  🎙 User Speaks      │
│  (Microphone)        │
└──────────┬───────────┘
           │
           ↓ Speech Recognition (STT)
┌──────────────────────┐
│  Convert to Text     │
│  "Hello, GLM-5"      │
└──────────┬───────────┘
           │
           ↓ Send to GLM-5
┌──────────────────────┐
│  GLM-5 Processes     │
│  Input               │
└──────────┬───────────┘
           │
           ↓ Returns Response
┌──────────────────────┐
│  GLM-5 Response:     │
│  "Hello! How can I   │
│   help you today?"   │
└──────────┬───────────┘
           │
           ↓ Speech Synthesis (TTS)
┌──────────────────────┐
│  🔊 System Speaks    │
│  Response Aloud      │
└──────────────────────┘
```

---

## 🎮 Controls

### Speech Recognition (STT)
- **Start Mic**: Begin listening for speech
- **Status**: IDLE → LISTENING → STOPPED (on errors)
- **Error Handling**: Stops after 2 errors, shows Retry button
- **Fallback**: Text input always available

### Speech Synthesis (TTS)
- **TTS ON**: GLM-5 responses are spoken aloud
- **TTS OFF**: Responses appear as text only
- **Toggle**: Click button to enable/disable
- **Auto-cancel**: New speech cancels previous

---

## 📊 API Details

### SpeechRecognition (STT)

**Browser Support:**
```javascript
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// Available in:
✅ Chrome 33+
✅ Edge 79+
✅ Safari 14.1+
✅ Electron (Chromium-based)
```

**Configuration:**
```javascript
state.recognition.continuous = true;        // Keep listening
state.recognition.interimResults = true;    // Show partial results
state.recognition.maxAlternatives = 1;      // Best result only
state.recognition.lang = 'en-US';           // Language
```

**Events:**
```javascript
.onresult    → Transcript received
.onerror     → Error handling (network, not-allowed, etc)
.onend       → Recognition ended (auto-restart if needed)
```

---

### SpeechSynthesis (TTS)

**Browser Support:**
```javascript
window.speechSynthesis

// Available in:
✅ Chrome 33+
✅ Edge 14+
✅ Safari 7+
✅ Firefox 49+
✅ Electron (Chromium-based)
```

**Configuration:**
```javascript
const utterance = new SpeechSynthesisUtterance(text);
utterance.lang = 'en-US';
utterance.rate = 1.0;      // Speed (0.1 - 10)
utterance.pitch = 1.0;     // Pitch (0 - 2)
utterance.volume = 1.0;    // Volume (0 - 1)
```

**Events:**
```javascript
.onstart  → Speaking started
.onend    → Speaking finished
.onerror  → Error during synthesis
```

**Methods:**
```javascript
speechSynthesis.speak(utterance)     // Start speaking
speechSynthesis.cancel()              // Stop speaking
speechSynthesis.pause()               // Pause
speechSynthesis.resume()              // Resume
speechSynthesis.getVoices()           // Get available voices
```

---

## 🔧 Code Implementation

### STT Integration

```javascript
// Initialize Speech Recognition
function initializeSpeech() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
        console.warn('⚠️ Speech recognition not supported');
        return false;
    }

    state.recognition = new SpeechRecognition();
    state.recognition.continuous = true;
    state.recognition.interimResults = true;
    state.recognition.lang = 'en-US';

    // Handle results
    state.recognition.onresult = (event) => {
        let finalTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
                finalTranscript += event.results[i][0].transcript;
            }
        }

        // Send to GLM-5
        if (finalTranscript) {
            addMessage('user', finalTranscript, 'speech');
            sendToGLM(finalTranscript);
            state.errorCount = 0; // Reset on success
        }
    };

    // Handle errors
    state.recognition.onerror = (event) => {
        state.errorCount++;
        // Error handling logic...
    };

    return true;
}

// Start listening
async function startListening() {
    state.errorCount = 0;
    await state.recognition.start();
}
```

### TTS Integration

```javascript
// Speak text using system TTS
function speakText(text) {
    if (!window.speechSynthesis) {
        console.warn('⚠️ Speech synthesis not supported');
        return;
    }

    // Cancel ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;

    // Use system default voice
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
        const englishVoice = voices.find(v => v.lang.startsWith('en'));
        if (englishVoice) {
            utterance.voice = englishVoice;
        }
    }

    utterance.onstart = () => {
        state.speaking = true;
    };

    utterance.onend = () => {
        state.speaking = false;
    };

    window.speechSynthesis.speak(utterance);
}

// Toggle TTS
function toggleTTS() {
    state.ttsEnabled = !state.ttsEnabled;
    
    if (!state.ttsEnabled) {
        window.speechSynthesis.cancel();
    }
}
```

---

## 🎨 UI Elements

### Control Bar
```
┌─────────────────────────────────────────────────┐
│ 🎙 IDLE  [Start Mic] [🔊 TTS ON] [Clear] [✕]  │
└─────────────────────────────────────────────────┘
```

**Buttons:**
- **Start Mic**: Toggle microphone on/off
- **TTS ON/OFF**: Enable/disable speech synthesis
- **Clear**: Clear chat history
- **✕**: Close window

### Status Indicators
```
STT: 🟢 Ready / 🟡 Listening / 🔴 Error
GLM: 🟢 Ready / 🟡 Thinking / 🟡 Speaking / 🔴 Error
```

### Chat Messages
```
👤 YOU (speech)
Hello, how are you?
10:30:45 AM

🤖 CHEENI (text)
I'm doing great! How can I assist you?
10:30:46 AM

🔊 Currently speaking response...
```

---

## ⚠️ Known Limitations

### STT (Speech Recognition)
1. **Network Dependency**: Requires Google servers (Web Speech API)
2. **Browser Support**: Not all browsers support it
3. **Permission Required**: Microphone permission needed
4. **Accuracy**: 70-85% (less than dedicated STT providers)
5. **Language Support**: Limited to specified language
6. **Background Noise**: Can affect accuracy

**Mitigation:**
- Text input always available as fallback
- Error handling stops after 2 attempts
- Manual retry button provided
- Recommendation: Integrate Deepgram for production

### TTS (Speech Synthesis)
1. **Voice Quality**: Depends on system voices
2. **Robotization**: May sound robotic
3. **Interruption**: User input doesn't pause speech
4. **Queue**: Multiple responses may overlap

**Mitigation:**
- Toggle button to disable TTS
- Auto-cancel previous speech
- Clear button stops all speech
- User control over playback

---

## ✅ Testing Checklist

- [x] STT: Microphone starts
- [x] STT: Speech detected
- [x] STT: Transcript appears
- [x] STT: Auto-send to GLM-5
- [x] TTS: System voice loaded
- [x] TTS: GLM response spoken
- [x] TTS: Toggle button works
- [x] TTS: Cancel on clear
- [x] Error handling: Network errors
- [x] Error handling: Permission denied
- [x] Error handling: No speech detected
- [x] Fallback: Text input works

---

## 🚀 Advanced Features (Future)

### 1. Multiple Voices
```javascript
// Voice selection dropdown
const voices = speechSynthesis.getVoices();
const voiceSelect = document.getElementById('voice-select');

voices.forEach(voice => {
    const option = document.createElement('option');
    option.value = voice.name;
    option.textContent = `${voice.name} (${voice.lang})`;
    voiceSelect.appendChild(option);
});

// Use selected voice
utterance.voice = voices.find(v => v.name === selectedVoice);
```

### 2. Speed Control
```javascript
// Speed slider
<input type="range" min="0.5" max="2" step="0.1" value="1" id="speed-slider">

// Apply speed
utterance.rate = parseFloat(speedSlider.value);
```

### 3. Pitch Control
```javascript
utterance.pitch = parseFloat(pitchSlider.value);
```

### 4. Volume Control
```javascript
utterance.volume = parseFloat(volumeSlider.value);
```

### 5. Highlight While Speaking
```javascript
// Highlight words as they're spoken
utterance.onboundary = (event) => {
    const wordIndex = event.charIndex;
    highlightWord(wordIndex);
};
```

---

## 📋 Comparison: System vs Dedicated APIs

| Feature | System APIs | Deepgram/AssemblyAI |
|---------|-------------|---------------------|
| **STT Accuracy** | 70-85% | 95-99% |
| **TTS Quality** | Robot-like | Natural |
| **Cost** | Free | $0.0043/min |
| **Offline** | ✅ TTS only | ❌ Requires internet |
| **Languages** | Limited | 50+ languages |
| **Real-time** | ✅ STT/TTS | ✅ Both |
| **Custom Models** | ❌ | ✅ Yes |
| **Speaker ID** | ❌ | ✅ Yes |

**Recommendation:**
- Use system APIs for MVP/Testing
- Upgrade to Deepgram + ElevenLabs for production

---

## 🎓 Quick Reference

```javascript
// STT - Start listening
await state.recognition.start();

// STT - Stop listening
state.recognition.stop();

// TTS - Speak text
const utterance = new SpeechSynthesisUtterance(text);
speechSynthesis.speak(utterance);

// TTS - Stop speaking
speechSynthesis.cancel();

// TTS - Get voices
const voices = speechSynthesis.getVoices();

// Check support
if (window.SpeechRecognition || window.webkitSpeechRecognition) {
    // STT supported
}

if (window.speechSynthesis) {
    // TTS supported
}
```

---

**Status:** ✅ Implemented and Working  
**Version:** 4.0.0 - System Speech Integration  
**Date:** 2026-08-28  
**Features:** STT (Speech-to-Text) + TTS (Text-to-Speech) Full Integration
