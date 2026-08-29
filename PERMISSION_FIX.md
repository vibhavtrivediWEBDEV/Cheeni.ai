# Screen Recording Permission Fix - System Audio Capture

## The Problem

When running the app with `npm start`, it appears as "Electron" in macOS System Preferences, which can cause permission recognition issues. The app was showing "Permission denied" even after you granted Screen Recording permission.

## The Solution

I've rebuilt the app as a proper macOS application bundle with the clear name "Invisible Overlay". This will appear correctly in System Preferences and should resolve the permission issue.

## What Changed

1. **Removed Permission Check**: The app now attempts to capture directly. If permission is truly granted, it will work immediately. If not, it will show a clear error message with instructions.

2. **Built as Proper App Bundle**: Created "Invisible Overlay.app" with:
   - App ID: `co.in.hypervision.invisible-overlay`
   - Product Name: "Invisible Overlay"
   - Proper macOS entitlements for audio capture

## Installation Steps

### Step 1: Install the Built App

```bash
# Open the DMG file
open "/Users/benosupport/Downloads/invisible-overlay/dist/Invisible Overlay-1.0.0-arm64.dmg"
```

OR manually:
1. Navigate to `dist/` folder
2. Double-click `Invisible Overlay-1.0.0-arm64.dmg`
3. Drag "Invisible Overlay" to Applications folder

### Step 2: Grant Screen Recording Permission

**Important**: After installing, the first time you click the "🔊 Sys Audio" button:

1. macOS will show a permission dialog for Screen Recording
2. Click **"Open System Preferences"**
3. Find **"Invisible Overlay"** in the list (not "Electron" or "Chrome")
4. **Enable the checkbox ✅** next to "Invisible Overlay"
5. **Restart the app completely** (Cmd+Q to quit, then reopen)

### Step 3: Test System Audio Capture

1. Open "Invisible Overlay" from Applications
2. Click "🔊 Sys Audio" button
3. It should now capture system audio (meetings, YouTube, music)
4. Audio will be transcribed using Whisper

## If You Still Have Permission Issues

If the permission still doesn't work after granting it:

### Option 1: Reset Screen Recording Permissions
```bash
# Reset all Screen Recording permissions
tccutil reset ScreenCapture

# Then restart app and grant permission again
```

### Option 2: Manual Permission Grant
1. Open **System Preferences** > **Privacy & Security** > **Screen Recording**
2. Click **+** button
3. Navigate to Applications folder
4. Select **"Invisible Overlay.app"**
5. Click **Open**
6. Restart the app

## Alternative: Use Development Mode

If you prefer to use development mode (`npm start`), grant permission to "Electron" in System Preferences:
1. Screen Recording settings will show it as "Electron"
2. Enable the checkbox for "Electron"
3. Completely quit and restart the app

## Technical Details

**Files Modified:**
- `public/index-stt-only.html` - Removed proactive permission check, now attempts capture directly
- `package.json` - Added build configuration for macOS app bundle
- `entitlements.mac.plist` - Added macOS entitlements for audio capture

**Built Files:**
- `dist/Invisible Overlay-1.0.0-arm64.dmg` - macOS disk image installer
- `dist/mac-arm64/Invisible Overlay.app` - Application bundle

## Why This Fixes the Issue

1. **Clear Identity**: The app now has a proper bundle ID (`co.in.hypervision.invisible-overlay`) and product name
2. **Proper Entitlements**: The app includes macOS entitlements file for audio capture
3. **Direct Capture Attempt**: Instead of checking permission status (which was showing "denied" incorrectly), the app now attempts capture directly, which will work if permission is actually granted

## Next Time You Run

After the first successful grant, macOS will remember the permission for "Invisible Overlay" and you won't need to grant it again.

---

**Created**: 2025-08-29
**Status**: ✅ Ready to test
