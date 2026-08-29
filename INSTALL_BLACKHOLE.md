# Install BlackHole - Step by Step

## Option 1: Download from Website (EASY)

### Step 1: Download BlackHole
1. Open this link: https://existential.audio/blackhole/
2. Click **"Download BlackHole 2ch"** (FREE version)
3. Wait for download to complete

### Step 2: Install BlackHole
1. Find the downloaded file: `BlackHole2ch.v2.0.4.pkg` (or similar)
2. Double-click to open
3. Click through the installer:
   - Continue → Continue → Agree → Install
4. Enter your Mac password when prompted
5. Wait for installation to complete
6. **Restart your Mac** (IMPORTANT!)

### Step 3: Set Up Multi-Output Device

1. Open **Audio MIDI Setup**:
   - Press `Cmd + Space`
   - Type "Audio MIDI Setup"
   - Press Enter

2. Create Multi-Output Device:
   - Click **+ button** (bottom left corner)
   - Select **"Create Multi-Output Device"**

3. Configure:
   - Check ✅ **Built-in Output** (or your speakers/headphones)
   - Check ✅ **BlackHole 2ch**
   - It should look like this:
   ```
   ☐ Built-in Output
   ☑ BlackHole 2ch
   ```

4. Set as Default:
   - Right-click "Multi-Output Device"
   - Select **"Use This Device For Sound Output"**
   - You'll see a music note icon appear

### Step 4: Test

1. Play a YouTube video
2. You should hear audio through your speakers
3. Audio is also going to BlackHole (virtual device)

### Step 5: Use in Our App

1. Open **Invisible Overlay** app
2. Click **"🎙 Mic"** button
3. If prompted, allow microphone access
4. The app will now capture ALL system audio through BlackHole
5. Start transcription - it will transcribe YouTube, meetings, everything!

---

## Option 2: Install Homebrew First (If you want)

If you prefer using terminal:

```bash
# Install Homebrew
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Then install BlackHole
brew install blackhole-2ch

# Restart Mac
sudo shutdown -r now
```

---

## What This Achieves

✅ **NO Screen Recording Permission Needed**
✅ Captures ALL system audio (Zoom, YouTube, Spotify, etc.)
✅ Works like a microphone input (our app already supports this)
✅ Perfect for American fast speakers in meetings
✅ Zero latency, high quality audio

---

## Quick Alternative: Loopback (Paid)

If you want even easier setup:
- App: **Loopback** by Rogue Amoeba
- Cost: $99 (30-day free trial)
- Website: https://rogueamoeba.com/loopback/
- Advantages: GUI interface, easy to set up

---

**Recommendation**: Use the FREE BlackHole method above. It's industry standard and works perfectly for your use case (capturing fast American speakers in meetings).

**After Installation**: You can REMOVE the "🔊 Sys Audio" button code since we no longer need ScreenCaptureKit/Screen Recording permission.
