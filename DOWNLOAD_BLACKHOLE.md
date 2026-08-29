# Download BlackHole - Manual Method

Since Homebrew is not installed, here are the manual download options:

## Option 1: Direct Website (EASIEST)

### Step 1: Open Website
1. Open: https://existential.audio/blackhole/
2. You'll see two buttons at the top:
   - "Donate $10"
   - "I can't afford to donate"

### Step 2: Click Button
- Click **"I can't afford to donate"** button
- A form will appear

### Step 3: Fill Form (Optional)
- Enter email address (optional - can skip)
- Click **"Download BlackHole 2ch"** button
- File will download: `BlackHole2ch.v2.0.4.pkg`

### Step 4: Install
1. Double-click the downloaded `.pkg` file
2. Click through installer:
   - Continue → Continue → Agree → Install
3. Enter Mac password when prompted
4. Wait for installation to complete
5. **Restart your Mac** ⚠️ IMPORTANT!

---

## Option 2: GitHub Releases

Download directly from GitHub:
```
https://github.com/ExistentialAudio/BlackHole/releases
```

Look for: `BlackHole2ch.v2.0.4.pkg` (or latest version)

---

## Option 3: Install Homebrew First (If you want)

If you prefer using terminal, install Homebrew first:

```bash
# Install Homebrew
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Then install BlackHole
brew install blackhole-2ch

# Restart Mac
sudo shutdown -r now
```

---

## After Installation

### Step 1: Configure Audio MIDI Setup
1. Open **Audio MIDI Setup** (Cmd+Space → "Audio MIDI Setup")
2. Click **+** (bottom left) → **Create Multi-Output Device**
3. Check:
   - ✅ **Built-in Output** (your speakers/headphones)
   - ✅ **BlackHole 2ch**
4. Right-click **"Multi-Output Device"** → **Use This Device For Sound Output**

### Step 2: Use in Invisible Overlay App
1. Click **"🎙 Mic"** button
2. Select **"BlackHole 2ch"** as input device
3. Done! Captures all system audio 🎉

---

## Quick Verification

After setup, test it:
1. Play a YouTube video
2. You should hear audio through speakers
3. Open our app
4. Click "🎙 Mic" and select BlackHole 2ch
5. Watch transcription appear!

---

**Recommendation**: Use Option 1 (Manual website download) - it's the simplest and doesn't require installing Homebrew.
