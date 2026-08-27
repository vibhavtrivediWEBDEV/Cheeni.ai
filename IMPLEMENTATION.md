# Implementation Guide - Chat Overlay

Complete implementation details for creating a production-ready Electron **chat overlay application** with messaging UI that works across all macOS Spaces, fullscreen apps, and during screen-sharing.

---

## 🎯 Core Features

### Chat UI Overlay
A modern, glassmorphism-styled chat application overlay with:
- **Message Input Box**: Type messages at the bottom
- **Message History**: Scrollable chat history
- **Send Button**: Send messages with Enter or click
- **Message Bubbles**: Sent (blue) and received (gray) message styles
- **Timestamps**: Each message shows time sent
- **Persistent Storage**: Messages saved to localStorage
- **Multi-Window**: Each display gets its own chat overlay

### Visibility Guarantee
The overlay remains visible on:
- All macOS Spaces (virtual desktops)
- Fullscreen apps (Zoom, Google Meet, browsers)
- During screen-sharing sessions
- On all connected displays

---

## 🎯 Core Problems Solved

### The Challenges
Electron overlay apps on macOS face three critical visibility issues:

1. **Fullscreen Spaces**: macOS creates exclusive Spaces for fullscreen apps (Zoom, Meet, Chrome). Regular Dock apps' windows are NOT rendered in these Spaces.

2. **Screen-Sharing Visibility**: On macOS Sonoma+, windows that should appear over screen-shared content require Screen Recording permission - even if not actually recording.

3. **Auto-Relaunch**: App bundles can register as Launch Agents and auto-restart when killed.

### The Solution
Two critical one-line fixes:

```javascript
// Fix 1: Hide from Dock (makes it accessory-style app)
if (process.platform === 'darwin') {
  app.dock.hide();
}

// Fix 2: Check Screen Recording permission (macOS Sonoma+)
const hasPermission = await ensureScreenRecordingPermission();
```

---

## 📋 Complete Implementation

### 1. Main Process Setup (`main.js`)

#### Required Imports
```javascript
const { app, BrowserWindow, screen, ipcMain, systemPreferences, desktopCapturer, shell } = require('electron');
const path = require('path');
```

#### Critical Fix 1: Hide from Dock

Add this **BEFORE** `app.whenReady()`:

```javascript
/**
 * CRITICAL: Hide from Dock to make overlay visible on fullscreen Spaces
 * Without this, macOS won't allow regular Dock apps to render over 
 * exclusive fullscreen Spaces created by Zoom/Meet/Chrome/etc.
 */
if (process.platform === 'darwin') {
  app.dock.hide();
}
```

**Why This Works:**
- Regular apps (Dock-visible) are NOT invited to other apps' fullscreen Spaces
- Accessory apps (`app.dock.hide()`) CAN render over fullscreen Spaces
- macOS treats them like screenshot tools, menu-bar apps, notifications

#### Window Creation with Full Visibility

```javascript
function createOverlayWindow(display) {
  const win = new BrowserWindow({
    width: 420,
    height: 550,        // Taller for chat UI
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  // macOS: Maximum visibility settings
  if (process.platform === 'darwin') {
    // Highest always-on-top level
    win.setAlwaysOnTop(true, 'screen-saver');
    
    // Visible on ALL workspaces including fullscreen apps
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    
    // Prevent hiding
    win.setMinimizable(false);
    win.setFullScreenable(false);
  }

  return win;
}
```

**Key Settings:**
- `'screen-saver'` level: Highest window level (above everything)
- `visibleOnFullScreen: true`: Can appear over fullscreen content
- `height: 550`: Optimized for chat interface with message history
- `app.dock.hide()`: Allows window to be invited to fullscreen Spaces

---

### 2. Screen Recording Permission Check

#### Permission Verification Function

```javascript
/**
 * Check and request Screen Recording permission (macOS Sonoma+)
 * Required for overlay to appear over fullscreen apps AND screen-sharing
 * Without this, WindowServer blocks compositing on fullscreen Spaces
 */
async function ensureScreenRecordingPermission() {
  if (process.platform !== 'darwin') return true;

  const status = systemPreferences.getMediaAccessStatus('screen');
  console.log('Screen Recording permission status:', status);

  if (status !== 'granted') {
    console.log('⚠️ Screen Recording permission NOT granted - requesting...');

    // Trigger macOS permission popup
    try {
      await desktopCapturer.getSources({ 
        types: ['screen'], 
        thumbnailSize: { width: 1, height: 1 } 
      });
    } catch (e) {
      console.log('Permission prompt triggered:', e.message);
    }

    // Open System Settings > Privacy & Security > Screen Recording
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');

    console.log('⚠️ GRANT Screen Recording permission, then RESTART the app!');
    console.log('⚠️ Overlay will ONLY work after permission + restart!');
    
    return false;
  }
  
  console.log('✅ Screen Recording permission granted - overlay will work!');
  return true;
}
```

**How It Works:**
1. Checks current permission status via `systemPreferences.getMediaAccessStatus('screen')`
2. If not granted, triggers permission popup using `desktopCapturer.getSources()`
3. Opens System Settings to the correct pane
4. **REQUIRES APP RESTART** after permission grant (macOS TCC cache)

#### Integration in App Lifecycle

```javascript
app.whenReady().then(async () => {
  // Check permission FIRST
  const hasPermission = await ensureScreenRecordingPermission();
  
  if (!hasPermission) {
    console.log('ACTION REQUIRED:');
    console.log('1. Grant Screen Recording permission');
    console.log('2. Restart this app');
  }
  
  // Setup display handlers
  setupDisplayEventHandlers();
  setupIPCHandlers();
  
  // Create windows
  createOverlaysForAllDisplays();
});
```

---

### 3. Re-Assertion Strategy

Overlay must be re-asserted after focus changes:

```javascript
// On blur (window loses focus)
win.on('blur', () => {
  if (win.isDestroyed()) return;
  win.setAlwaysOnTop(true, 'screen-saver', 1);
  win.showInactive();
  
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
});

// On show
win.on('show', () => {
  if (win.isDestroyed()) return;
  win.setAlwaysOnTop(true, 'screen-saver', 1);
  
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
});

// Periodic re-assertion (every 250ms)
const focusInterval = setInterval(() => {
  if (win.isDestroyed()) {
    clearInterval(focusInterval);
    return;
  }
  
  win.setAlwaysOnTop(true, 'screen-saver');
  win.showInactive();
  
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
}, 250);
```

**Why Re-Assertion Is Needed:**
- macOS can demote window level after certain events
- Focus changes, workspace switches can affect visibility
- Ensures overlay stays on top no matter what

---

## 🧪 Verification Steps

### Test 1: Fullscreen Apps
1. Run app: `npm start`
2. Open Zoom/Meet/Chrome in fullscreen mode
3. ✅ Overlay should appear ON TOP of fullscreen content

### Test 2: Multiple Spaces
1. Create multiple Desktop Spaces
2. Switch between them
3. ✅ Overlay should be visible on ALL Spaces

### Test 3: Screen-Sharing
1. Start Zoom/Meet/Teams call
2. Share your screen
3. ✅ Overlay should be visible DURING screen-share

### Test 4: Permission Flow
1. Fresh macOS install
2. Run `npm start`
3. ✅ Should see "Screen Recording" permission popup
4. Grant permission
5. Restart app
6. ✅ Overlay works everywhere

---

## 🔍 Debugging

### Check Console Output

**Permission Missing:**
```
Screen Recording permission status: denied
⚠️ Screen Recording permission NOT granted - requesting...
⚠️ GRANT Screen Recording permission, then RESTART the app!
```
**Solution:** Grant permission in System Settings, restart app

**Permission Granted:**
```
Screen Recording permission status: granted
✅ Screen Recording permission granted - overlay will work!
```

**Window Creation:**
```
Found 1 display(s)
Created overlay window for display 1 at position (1020, 80)
```

### Verify Dock Is Hidden

Check that app icon is NOT in Dock:
```bash
ps aux | grep "Invisible Overlay"
```
Should show process running but NOT appear in Dock.

### Verify Permission Status

Manually check:
```javascript
const { systemPreferences } = require('electron');
console.log(systemPreferences.getMediaAccessStatus('screen'));
// Output: 'granted', 'denied', or 'restricted'
```

---

## ⚠️ Critical Gotchas

### Gotcha 1: Permission Requires Restart
**Issue:** Permission status won't change immediately after granting  
**Solution:** MUST restart app after granting Screen Recording permission

### Gotcha 2: Auto-Relaunch
**Issue:** App keeps starting after quitting  
**Cause:** Registered as Launch Agent  
**Solution:**
```bash
# Check for launch agent
launchctl list | grep invisible

# Remove launch agent
launchctl remove application.com.invisible-overlay.app.XXXXXX

# Kill all processes
pkill -9 -f "Invisible Overlay"
```

### Gotcha 3: Window Position on Multiple Displays
**Issue:** Windows appear at wrong coordinates  
**Cause:** Each display has its own coordinate origin  
**Solution:** Use `display.bounds.x + offsetX` for absolute positioning

### Gotcha 4: Content Protection Works on Both Platforms
**Issue:** Documentation said `setContentProtection(true)` is Windows-only  
**Fact:** Works on both macOS and Windows to hide window during screen-sharing  
**Solution:** Use `setContentProtection(true)` on both platforms for privacy

```javascript
// Add after window creation
win.setContentProtection(true);
```

---

## 📊 Feature Matrix

| Feature | Windows | macOS | Linux |
|---------|---------|-------|-------|
| Always on Top | ✅ | ✅ | ✅ |
| Fullscreen Spaces | N/A | ✅ (requires dock.hide) | ❓ |
| Screen-Share Visibility | ✅ | ✅ (requires permission) | ❓ |
| Content Protection | ✅ | ❌ | ❓ |
| Multi-Display | ✅ | ✅ | ✅ |

---

## 🚀 Production Checklist

- [x] `app.dock.hide()` added (macOS)
- [x] Screen Recording permission check
- [x] `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })`
- [x] `setAlwaysOnTop(true, 'screen-saver')`
- [x] Re-assertion on blur/show
- [x] Periodic re-assertion (250ms)
- [x] Launch Agent removal on uninstall
- [x] Permission guide in README
- [x] Multi-display support
- [x] Display hot-plug handling

---

## 📚 References

- [Electron BrowserWindow Documentation](https://www.electronjs.org/docs/latest/api/browser-window)
- [Electron app.dock.hide()](https://www.electronjs.org/docs/latest/api/app#appdockhide-macos)
- [Electron systemPreferences.getMediaAccessStatus()](https://www.electronjs.org/docs/latest/api/system-preferences#systempreferencesgetmediaaccessstatusmediatype-macos)
- [macOS Window Levels](https://developer.apple.com/documentation/appkit/nswindow/level)
- [macOS Fullscreen Spaces](https://developer.apple.com/library/archive/documentation/Performance/Conceptual/power_efficiency_guidelines_osx/AppNap.html)

---

## 🎓 Key Learnings

### Learning 1: Dock Apps vs Accessory Apps
macOS strictly separates:
- **Dock Apps**: Regular apps with Dock icon, NOT invited to fullscreen Spaces
- **Accessory Apps**: Hidden from Dock, CAN render over fullscreen Spaces

Use `app.dock.hide()` to become accessory-style.

### Learning 2: TCC Permissions Cache
macOS's Trusted Computing Center (TCC) caches permission states:
- Changes don't take effect immediately
- **Requires app restart** for permission changes
- Cannot force reload of permission cache

### Learning 3: Window Level Hierarchy
macOS window levels (lowest to highest):
1. `normal` - Regular windows
2. `floating` - Floating panels
3. `modal-panel` - Modal dialogs
4. `main-menu` - Menu bar
5. `status` - Status items
6. `pop-up-menu` - Pop-up menus
7. `screen-saver` - **Highest we use** (overlay apps)

---

## ✅ Success Metrics

Overlay is working correctly when:
1. ✅ Visible on all Desktop Spaces
2. ✅ Appears over fullscreen Zoom/Meet/Chrome
3. ✅ Stays visible during screen-sharing
4. ✅ Remains on top after workspace switches
5. ✅ No Dock icon present
6. ✅ "Screen Recording" permission granted
7. ✅ Auto-reasserts every 250ms
8. ✅ Works on all connected displays

---

**Implementation completed: 2026-08-27**

This guide provides everything needed to create a production-ready fullscreen-compatible overlay application for macOS.
