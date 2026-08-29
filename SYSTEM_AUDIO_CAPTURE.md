# System Audio Capture Feature

## Overview
Capture system audio from meetings, YouTube, music, or any application playing audio on your Mac.

## Features
- ✅ Separate from microphone recording
- ✅ Captures system audio (meetings, YouTube, music, etc.)
- ✅ Offline transcription via Whisper
- ✅ No network dependency
- ✅ Fast transcription (tiny model)

## Requirements

### 1. Screen Recording Permission (CRITICAL)
**macOS System Preferences:**
1. Go to **System Preferences** → **Privacy & Security** → **Screen Recording**
2. Find "Electron" or "Cheeni.ai" in the list
3. **Enable** the checkbox
4. **Restart the app**

### 2. How It Works
When you click "🔊 Sys Audio":
1. App requests available audio sources (windows/screens)
2. Selects the first available screen
3. Captures system audio playing on that screen
4. Records audio while button shows "🔴 Stop"
5. Click "Stop" to transcribe via Whisper

### 3. Supported Audio Sources
- ✅ Google Meet / Zoom / Microsoft Teams meetings
- ✅ YouTube videos
- ✅ Spotify / Apple Music
- ✅ Netflix / Prime Video
- ✅ Any application playing audio

## Known Limitations

### macOS Electron Limitation
Electron's `desktopCapturer` may have issues capturing system audio on some macOS versions. This is a known Electron limitation.

**Workaround if it doesn't work:**
1. Use the "🎙 Mic" button instead to record through your microphone
2. Or use third-party tools like BlackHole/Soundflower to route system audio to a virtual microphone

### Error: "Failed to get sources"
**Cause:** Screen Recording permission not granted
**Solution:** Grant permission in System Preferences and restart app

### Error: "No audio track found"
**Cause:** Selected window/screen not playing audio
**Solution:** Make sure the target window has audio playing (YouTube video, meeting, etc.)

## Alternative: Use Microphone
If system audio capture doesn't work reliably on your Mac, use the **"🎙 Mic"** button to capture:
- Your voice (microphone)
- OR hold your Mac near speakers to capture system audio

## Technical Details

### Implementation
- `desktopCapturer.getSources()` - Main process (IPC)
- `navigator.mediaDevices.getUserMedia()` - Renderer process
- `chromeMediaSource: 'desktop'` - Audio constraint
- `MediaRecorder` - Audio capture
- `Whisper (tiny model)` - Transcription

### IPC Flow
```
Renderer: startSystemAudioCapture()
  → Preload: getSystemAudioSources()
    → Main: ipcMain.handle('get-desktop-sources')
      → desktopCapturer.getSources()
        → Returns: [{ id, name, thumbnail }]
          → Renderer: getUserMedia({ audio: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: source.id }}})
```

## Troubleshooting

### Check Permissions
```bash
# Terminal command to check Screen Recording permission
sqlite3 ~/Library/Application\ Support/com.apple.TCC/TCC.db "SELECT client, auth_value FROM access WHERE service='kTCCServiceScreenCapture'"
```

### Restart App
After granting Screen Recording permission:
1. Close the app completely (Cmd+Q)
2. Reopen the app
3. Try "🔊 Sys Audio" again

### Check Console Logs
Open DevTools (Cmd+Option+I) to see detailed logs:
- Sources found
- Audio tracks captured
- Recording status
- Transcription results

## Future Improvements
- [ ] Add source picker UI (select which window/screen)
- [ ] Add virtual audio device support (BlackHole integration)
- [ ] Add real-time audio level indicator
- [ ] Add audio recording duration display

## Support
If you continue experiencing issues:
1. Check macOS version (needs macOS 10.15+)
2. Check Electron version (v33+)
3. Check Screen Recording permission status
4. Try restarting the app
5. Try restarting your Mac
