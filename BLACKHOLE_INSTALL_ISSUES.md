# BlackHole Installation - Simple Steps

## Problem: No sudo access, Homebrew can't be installed

Since you don't have sudo access, we need to use alternative methods.

---

## Solution: Manual Download & Installation

### Method 1: Direct Download Link (Try This)

Open this link in your browser:
```
https://github.com/ExistentialAudio/BlackHole/releases
```

1. Scroll down to find **"Assets"** section
2. Click to expand Assets
3. Look for: `BlackHole2ch.v2.0.4.pkg` (or latest version)
4. Click to download
5. Double-click the downloaded `.pkg` file to install
6. **Restart your Mac**

---

### Method 2: Use Alternative Audio Capture

If BlackHole doesn't work without admin access, use these alternatives:

#### Option A: OBS Studio (Recommended)
1. Download OBS: https://obsproject.com/download
2. Install OBS (no sudo needed for user installation)
3. Add "Audio Output Capture" source
4. Use OBS virtual audio device for system audio capture

#### Option B: Loopback Trial (Easiest)
- Download: https://rogueamoeba.com/loopback/
- 30-day free trial
- No sudo needed
- GUI-based setup
- Very easy to use

#### Option C: Built-in macOS Solutions
1. **Use "AVAudioEngine" in our app** (requires code change)
2. **Use Screen Recording with audio** (our previous approach)
3. **QuickTime Player** (for manual recording)

---

## Alternative: Request Admin Access

Ask your Mac administrator to:
```bash
# Give you sudo access OR
sudo brew install blackhole-2ch
```

---

## Quick Test Without BlackHole

**Current app already works for:**
- ✅ Microphone capture (for your voice)
- ✅ Meeting transcription (if you use speaker)
- ✅ Interview practice

**You can test right now:**
1. Use "🎙 Mic" button for your voice
2. For meeting audio: position speaker near microphone
3. Or use external audio interface

---

## Recommendations for Your Use Case (American Fast Speakers)

Since you need to capture meeting audio:

1. **Best**: Get admin access, install BlackHole
2. **Quick**: Use Loopback 30-day trial
3. **Free**: Use OBS audio capture
4. **Workaround**: Use speaker mode (play meeting through speakers, capture with mic)

---

## Need Help?

If you can't install BlackHole, I can modify the app to use alternative audio capture methods that don't need admin rights.

What would you prefer?
