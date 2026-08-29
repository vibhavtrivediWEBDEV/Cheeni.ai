# Test System Audio Capture - Step by Step

## ✅ Setup Complete!
BlackHole 64ch successfully detected and auto-selected!

---

## 🎯 How to Test (YouTube se audio capture karna):

### Step 1: Play YouTube Video
1. Open YouTube in browser
2. Play any video (interview, music, tutorial - koi bhi)
3. **IMPORTANT:** Volume rakho medium-high (browser volume bhi)

### Step 2: Check System Output
1. Open **System Settings** → **Sound** → **Output**
2. Make sure **"Multi-Output Device 2"** is selected
3. Tumhe YouTube ka audio speakers se sunna chahiye ✅

### Step 3: Use App
1. **Invisible Overlay app** kholo
2. Device selector me **"BlackHole 64ch (Virtual)"** selected hai (already done ✅)
3. **"🎙 Mic"** button click karo
4. Button red ho jayega: **"🔴 Stop"**

### Step 4: Watch Transcription
1. YouTube video chal raha hai
2. App me transcription dikhega (3-5 seconds delay)
3. Console me logs:
   ```
   Using audio device: BlackHole 64ch (Virtual)
   音频chunks received: X
   Transcription: [video ka text]
   ```

---

## 🔍 Debugging (Agar audio nahi aa raha):

### Check 1: System Sound Output
```bash
# Open System Settings → Sound → Output
# Should show: Multi-Output Device 2 (with 🎵 icon)
```

### Check 2: YouTube Audio
- YouTube video ka volume **MAX** karo
- Browser volume **MAX** karo
- Audio sunna chahiye speakers se

### Check 3: Audio MIDI Setup
- Multi-Output Device 2 me dono checked:
  - ☑️ MacBook Air Speakers
  - ☑️ BlackHole 64ch

### Check 4: App Console Logs
Open browser DevTools (Cmd+Option+I):
```
🎤 Using audio device: BlackHole 64ch (Virtual)
✅ Whisper transcription started
音频chunks received: XX
```

---

## 🎬 Perfect Test Video

Use this interview video (American English, fast speakers):
```
https://www.youtube.com/watch?v=dQw4w9WgXcQ
```

Ya koi bhi:
- Interview videos
- Technical talks
- Music videos (lyrics transcription)
- Podcasts

---

## ✅ Expected Results

**Console logs:**
```
🎤 Found audio input devices: (3) ['Default...', 'BlackHole 64ch (Virtual)', '...']
✅ BlackHole device selected: BlackHole 64ch (Virtual)
🎤 Using audio device: BlackHole 64ch (Virtual)
音频chunks received: 45
Transcribing audio...
Transcription: "Never gonna give you up, never gonna let you down..."
```

**App UI:**
- Transcription text appears in chat window
- Real-time updates (every 5-10 seconds)
- STT status shows: "Whisper Ready"

---

## 🎯 Test Checklist

- [ ] YouTube video playing
- [ ] Audio heard through speakers
- [ ] System Output = Multi-Output Device 2
- [ ] App shows "BlackHole 64ch (Virtual)" selected
- [ ] Click "🎙 Mic" button (turns red)
- [ ] Transcription appears in app
- [ ] Console logs show transcription

---

## 🚨 Common Issues

### Issue 1: No transcription
**Solution:** Check YouTube volume is loud enough

### Issue 2: Empty device list
**Solution:** Refresh app, check microphone permission

### Issue 3: Wrong device selected
**Solution:** Manually select "BlackHole 64ch (Virtual)" from dropdown

---

## 🎤 Pro Tips

1. **Best Audio Quality:**
   - YouTube volume: 80-100%
   - Browser volume: MAX
   - System volume: Medium

2. **For Meetings:**
   - Join Zoom/Teams/Meet
   - Select "Multi-Output Device 2" as speaker
   - Click "🎙 Mic" in app
   - All participants transcribed!

3. **For American Fast Speakers:**
   - BlackHole captures crystal clear audio
   - Whisper transcribes accurately
   - No permission issues!

---

## 📊 Current Status

✅ BlackHole 64ch installed
✅ Multi-Output Device 2 configured
✅ Device auto-detected in app
✅ Device selector showing all options
✅ Ready to capture!

---

**Ab test karo: YouTube video play karo, "🎙 Mic" dabao, aur transcription dekho!** 🎉
