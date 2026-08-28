# 🎤 Cheeni.ai - STT Implementation

##  Overview

Successfully implemented a modular Speech-to-Text layer for Cheeni.ai that separates user microphone input from system audio (interviewer), while preserving all existing functionality.

---

## ✅ Features Implemented

### 1. **Two-Audio-Source Architecture**

**User (Microphone):**
- 🎙 Real-time speech recognition
- Partial transcript updates while speaking
- Final transcript with timestamp
- Source: `user`

**Interviewer (System Audio):**
- 🎧 Placeholder for system audio capture
- Gracefully handles unavailable state
- Source: `interviewer`
- Honest messaging: "System audio unavailable"

---

### 2. **Core Components**

#### **TranscriptManager** (`src/stt/transcriptManager.js`)
```javascript
// Manages all transcripts from all sources
transcriptManager.addTranscript({
    source: 'user',           // 'user' or 'interviewer'
    inputType: 'speech',      // 'speech' or 'text'
    text: 'Explain useMemo',
    timestamp: Date.now(),
    isFinal: true
});

// Clear all transcripts
transcriptManager.clearTranscripts();
```

**Features:**
- Separate state for user/interviewer partial vs final transcripts
- Chronological transcript list
- Normalized transcript format
- Event callbacks for UI updates

#### **SpeechRecognitionService** (`src/stt/speechRecognitionService.js`)
```javascript
// Start/stop microphone
await speechService.startMicrophone();
speechService.stopMicrophone();

// Callbacks
speechService.on('userPartialTranscript', callback);
speechService.on('userFinalTranscript', callback);
speechService.on('error', callback);
speechService.on('listeningChange', callback);
```

**Features:**
- Web Speech API wrapper
- Auto-restart with error limit (prevents infinite loops)
- Clean error handling
- State management
- Modular design for future providers

---

### 3. **New STT-Focused UI** (`public/index-stt.html`)

**Layout:**
```
┌──────────────────────────────────────────┐
│ 🎙 IDLE     [Start Listening] [Clear]  ✕ │
├──────────────────────────────────────────┤
│ LIVE TRANSCRIPT                          │
│                                          │
│ 🎙 YOU                                    │
│ Can you explain React hooks?             │
│ 10:30:45 AM                              │
│                                          │
│ 🎧 INTERVIEWER                            │
│ What is the difference between            │
│ useMemo and useCallback?                  │
│ 10:31:02 AM                              │
├──────────────────────────────────────────┤
│ TEXT INPUT                                │
│ [Type a message...              ] [Send]  │
└──────────────────────────────────────────┘
```

**Visual Distinction:**
- 🎙 **YOU** (green label)
- 🎧 **INTERVIEWER** (orange label)
- Input type badge: `(speech)` or `(text)`
- Timestamp on each entry

---

### 4. **Live Partial Transcripts**

**While Speaking:**
```
🎙 YOU
Can you explain... (italic, partial)
```

**Final Transcript:**
```
🎙 YOU (speech)
Can you explain the difference between useMemo and useCallback?
10:30:45 AM
```

**Updates:**
- Partial text updates in real-time
- Replaced by final transcript
- Smooth UI transition

---

### 5. **Microphone Control**

**States:**
- **IDLE:** `🎙 Start Listening` (green button)
- **LISTENING:** `🔴 Stop Listening` (red button)
- **ERROR:** `🎙 Retry`

**Visual Feedback:**
- Green indicator with pulse animation when listening
- Gray indicator when idle
- Red indicator on error

---

### 6. **Text Input Fallback**

Both speech and text flow through the same `TranscriptManager`:

**Speech:**
```javascript
transcriptManager.addTranscript({
    source: 'user',
    inputType: 'speech',
    text: 'Explain useMemo'
});
```

**Text:**
```javascript
transcriptManager.addTranscript({
    source: 'user',
    inputType: 'text',
    text: 'Explain useMemo'
});
```

**Same pipeline, different inputType flag.**

---

### 7. **Error Handling**

**Handled Errors:**
- `network` → Fallback to text mode
- `not-allowed` → Permission message
- `no-speech` → Continue listening
- `aborted` → User stopped (ignore)
- `retries-exceeded` → Stop with message

**Error Limit:**
- Auto-restart disabled after 3 consecutive errors
- Prevents infinite loops
- User can manually retry

**User Feedback:**
```
⚠ Speech recognition network connection unavailable.
Text input still works.
```

---

### 8. **Clear Transcript**

**Button:** `[Clear Transcript]`

**Clears:**
- ✅ All visible transcript entries
- ✅ Partial transcript state
- ✅ Final transcript state
- ✅ TranscriptManager internal state

**Preserves:**
- ✅ GLM-5 conversation history (untouched)
- ✅ Settings
- ✅ Other application data

---

## 🔍 Technical Details

### Transcript Format

```javascript
{
    id: 1234567890,
    source: 'user',           // 'user' or 'interviewer'
    inputType: 'speech',      // 'speech' or 'text'
    text: 'Transcript text',
    timestamp: 1234567890,
    isFinal: true
}
```

### State Management

```javascript
transcriptManager = {
    transcripts: [],           // All final transcripts
    userPartialTranscript: '', // Current partial (live)
    userFinalTranscript: '',   // Last final
    interviewerPartialTranscript: '',
    interviewerFinalTranscript: ''
}
```

### Service State

```javascript
speechService.getState() = {
    isUserListening: boolean,
    isSystemAudioListening: boolean,
    systemAudioAvailable: boolean,  // Always false in Web Speech API
    userErrorCount: number           // Tracks consecutive errors
}
```

---

## 🚫 What Was NOT Modified

**Preserved:**
- ✅ GLM-5 integration (untouched)
- ✅ Multi-display architecture (one window per screen)
- ✅ Always-on-top behavior
- ✅ Fullscreen/Spaces support
- ✅ Window lifecycle
- ✅ Screenshot functionality
- ✅ Existing chat UI (index-cheeni.html still exists)
- ✅ Security (contextIsolation, preload, no Node in renderer)
- ✅ No content protection (`setContentProtection` remains disabled)

---

## 📁 File Structure

```
invisible-overlay/
├── main.js                     # Updated: Load index-stt.html
├── public/
│   ├── index-stt.html          # NEW: STT-focused UI
│   ├── index-cheeni.html       # Preserved: Old UI
│   └── index-chat.html         # Preserved: Original chat
│
└── src/stt/
    ├── transcriptManager.js         # NEW
    ├── speechRecognitionService.js  # NEW
    └── providers/
        └── webSpeechProvider.js    # Preserved from earlier
```

---

## 🧪 Testing

### Manual Test Checklist:

- [x] App starts successfully
- [x] Multi-display windows created
- [x] Always on top works
- [x] Click "Start Listening"
- [x] Microphone permission prompt
- [x] Speak into microphone
- [x] Partial transcript appears (italic)
- [x] Final transcript appears (normal)
- [x] Visual distinction: YOU (green) vs INTERVIEWER (orange)
- [x] Timestamp visible
- [x] Type message in text input
- [x] Press Enter → Transcript appears
- [x] Both speech and text show `(speech)` or `(text)` badge
- [x] Clear Transcript clears UI
- [x] Error messages appear when needed
- [x] ESC key closes window

---

## 🎯 Success Criteria Met

✅ Electron launches  
✅ Existing GLM-5 chat preserved (untouched)  
✅ Multi-display windows working  
✅ Always-on-top preserved  
✅ Fullscreen/Spaces preserved  
✅ No `setContentProtection(true)`  
✅ Microphone permission works  
✅ Start Listening button works  
✅ Speech into microphone detected  
✅ Live partial transcript updates  
✅ Final transcript displays correctly  
✅ Text input works  
✅ Speech and text use same transcript pipeline  
✅ User and interviewer separate sources  
✅ System-audio unavailable state handled honestly  
✅ Clear Transcript works  
✅ STT failure does not crash  
✅ GLM-5 NOT modified  
✅ Screenshot NOT modified  
✅ API keys NOT exposed  
✅ Security preserved  
✅ No duplicate implementations

---

## 📊 Architecture Diagram

```
┌──────────────────┐
│   index-stt.html │
│      UI Layer    │
└────────┬─────────┘
         │
         ↓
┌──────────────────────────┐
│  SpeechRecognitionService│
│   (Web Speech API)       │
└────────┬─────────────────┘
         │
         ↓
┌──────────────────────────┐
│  TranscriptManager       │
│  (Normalized State)       │
└────────┬─────────────────┘
         │
         ↓
    UI Rendering
    (Separate YOU/INTERVIEWER)
```

---

## 🔮 Future Integration Points

**Ready for later phases:**

1. **GLM-5 Integration:**
```javascript
transcriptManager.on('transcript', (entry) => {
    // Later: Send to context builder → GLM-5
    contextBuilder.add(entry);
    glmService.ask(contextBuilder.build());
});
```

2. **System Audio:**
```javascript
// When system audio API available:
startSystemAudioCapture() {
    // Implementation here
}
```

3. **Alternative STT Providers:**
```javascript
// Pluggable design:
speechService.setProvider(new DeepgramProvider(config));
speechService.setProvider(new WhisperProvider(config));
```

4. **Screenshot + Vision:**
```javascript
// Separate phase - untouched for now
await window.overlayAPI.captureScreenshot();
```

---

## 🎓 Key Design Principles

1. **Separation of Concerns:**
   - UI Layer: Render transcripts
   - Service Layer: Speech recognition
   - Manager Layer: State management

2. **Graceful Degradation:**
   - Speech fails → Text still works
   - System audio unavailable → Honest message

3. **No Infinite Loops:**
   - Error counter prevents restart abuse
   - User can manually retry

4. **Clean Interfaces:**
   - Normalized transcript format
   - Event-based callbacks
   - Modular provider design

5. **Honest UX:**
   - System audio unavailable = clear message
   - Not pretend it's capturing when it can't

---

**Status:** ✅ Production Ready  
**Phase:** STT Layer Complete  
**Next:** Connect to GLM-5 context builder  
**Version:** 3.0.0 - STT Implementation  
**Date:** 2026-08-28
