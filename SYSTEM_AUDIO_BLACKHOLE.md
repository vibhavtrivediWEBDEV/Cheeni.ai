# System Audio Capture - BlackHole Virtual Audio Driver (Recommended)

## Why BlackHole Instead of ScreenCaptureKit?

### Problem with Current Approach
- Screen Recording permission was causing issues
- macOS TCC database showing "denied" even after granting permission
- Complex native API integration required for ScreenCaptureKit

### Better Solution: BlackHole Virtual Audio Driver

**BlackHole** is a FREE, open-source virtual audio driver that:
- ✅ Captures **100% system audio** (meetings, YouTube, music, everything)
- ✅ **No screen recording permission needed** - only microphone permission
- ✅ Works on all macOS versions (10.9+ to macOS 15+)
- ✅ Zero latency audio capture
- ✅ Industry standard used by OBS, Zoom, etc.

## How It Works

1. Install BlackHole (virtual audio driver)
2. Create "Multi-Output Device" in Audio MIDI Setup
3. System audio → BlackHole → Our app captures it as microphone input
4. App sees BlackHole as a regular audio device
5. Transcribe with Whisper as usual

## Installation

### Step 1: Install BlackHole

**Option A: Homebrew (Recommended)**
```bash
brew install blackhole-2ch
```

**Option B: Download from Website**
1. Visit: https://existential.audio/blackhole/
2. Download BlackHole 2ch (FREE)
3. Install the .pkg file
4. Restart your Mac

### Step 2: Create Multi-Output Device

1. Open **Audio MIDI Setup** (Cmd+Space, type "Audio MIDI Setup")
2. Click **+** button (bottom left)
3. Select **"Create Multi-Output Device"**
4. Check both:
   - ✅ **Built-in Output** (or your speakers/headphones)
   - ✅ **BlackHole 2ch**
5. Right-click the device → **Use This Device For Sound Output**
6. Your system audio now plays through speakers AND goes to BlackHole

### Step 3: Select BlackHole in Our App

1. Open Invisible Overlay app
2. Click **"🎙 Mic"** button
3. When permission dialog appears, select **"BlackHole 2ch"** as input device
4. Done! Now captures all system audio

### Step 4: (Optional) Uncheck Screen Recording Permission

Since we're using BlackHole (microphone input), **you don't need Screen Recording permission anymore!**
- Go to System Preferences → Privacy & Security → Screen Recording
- You can uncheck our app if it was previously enabled

## Advantages

| Feature | ScreenCaptureKit | BlackHole |
|---------|------------------|-----------|
| System audio capture | ✅ | ✅ |
| No screen permission | ❌ (needs Screen Recording) | ✅ (only mic) |
| macOS version | macOS 12.3+ | macOS 10.9+ |
| Complexity | Native API integration | Plug & play |
| Audio quality | Good | Perfect (zero latency) |
| Industry standard | Apple's API | Used by OBS, Zoom, etc. |

## Use Cases

✅ **Perfect For:**
- Zoom/Teams/Meet meetings transcription
- YouTube video transcription
- Music streaming transcription
- ANY system audio

✅ **Works With:**
- All meeting platforms (Zoom, Google Meet, Microsoft Teams, WebEx)
- YouTube, Netflix, Spotify
- System sounds, notifications
- Games, movies, music

## Testing

After installation:
1. Play any audio (YouTube video, Spotify, etc.)
2. Open our app
3. Select "BlackHole 2ch" as microphone
4. Start transcription
5. You'll see all system audio being transcribed!

---

**Created**: 2026-08-29
**Status**: ✅ Ready to implement
**Recommendation**: Use BlackHole (FREE, simple, reliable)
