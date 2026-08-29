# System Audio Capture Debug Guide

## Issue Found

The error `sources.find is not a function` occurs because the IPC handler returns `{ error: message }` instead of an array when Screen Recording permission is denied.

## Roots Cause Analysis

1. **preload.js** - Was importing `desktopCapturer` unnecessarily (it cannot be used in preload in Electron 33+)
2. **main.js** - Returns error object `{ error: message }` when permission is denied
3. **index-stt-only.html** - Trying to call `.find()` on error object instead of array

## Debugging Steps

### Step 1: Run App in Dev Mode to See Console Logs

```bash
cd /Users/benosupport/Downloads/invisible-overlay
npm start
```

### Step 2: Check Terminal Console Output

When you click "🔊 Sys Audio" button, watch the **Terminal** (not DevTools) for these logs:

```
🔍 [Main] get-desktop-sources called, attempting desktopCapturer.getSources()
✅ [Main] Found X desktop sources
✅ [Main] Returning X mapped sources
```

OR error:
```
❌ [Main] Failed to get desktop sources: [error]
❌ [Main] Error stack: [stack trace]
```

### Step 3: Check Renderer Console (DevTools)

In the app window, the renderer will log:
```
🔍 Attempting to get desktop sources...
📋 Sources response: [object]
📋 Sources type: object Is array: true/false
```

### Step 4: Expected Results

**If Permission is GRANTED:**
- Main process: `✅ Found X desktop sources`
- Renderer: `Sources type: object Is array: true`
- No error, capture starts

**If Permission is DENIED:**
- Main process: `❌ Failed to get desktop sources`
- Renderer: Shows permission error message
- Error banner appears with instructions

## What Was Fixed

1. **Removed unused import** from preload.js: `desktopCapturer` 
2. **Added detailed logging** in main.js IPC handler:
   - Logs when handler is called
   - Logs number of sources found
   - Logs mapped sources count
   - Logs full error object and stack trace on failure
3. **Added proper validation** in index-stt-only.html:
   - Check if `Array.isArray(sources)` before using `.find()`
   - Wrapped IPC call in try-catch
   - Better error messages

## Current Code State

**main.js handler:**
```javascript
ipcMain.handle('get-desktop-sources', async (event) => {
  try {
    console.log('🔍 [Main] get-desktop-sources called');
    const sources = await desktopCapturer.getSources({ 
      types: ['window', 'screen'],
      fetchWindowIcons: false,
      thumbnailSize: { width: 150, height: 150 }
    });
    
    console.log(`✅ [Main] Found ${sources.length} desktop sources`);
    const mappedSources = sources.map(source => ({
      id: source.id,
      name: source.name,
      thumbnail: source.thumbnail.toDataURL()
    }));
    
    console.log(`✅ [Main] Returning ${mappedSources.length} mapped sources`);
    return mappedSources;
  } catch (error) {
    console.error('❌ [Main] Failed to get desktop sources:', error);
    console.error('❌ [Main] Error stack:', error.stack);
    return { error: error.message || String(error) };
  }
});
```

**preload.js:**
```javascript
// Removed desktopCapturer import (not needed in preload)
const { contextBridge, ipcRenderer } = require('electron');

getSystemAudioSources: async () => {
  return await ipcRenderer.invoke('get-desktop-sources');
}
```

**index-stt-only.html:**
```javascript
let sources;
try {
  sources = await window.overlayAPI.getSystemAudioSources();
  console.log('📋 Sources type:', typeof sources, 'Is array:', Array.isArray(sources));
} catch (error) {
  console.error('❌ Exception getting sources:', error);
  return;
}

if (!Array.isArray(sources)) {
  console.error('❌ Sources is not an array:', sources);
  return;
}
```

## Next Steps

1. Run `npm start` to see detailed console logs
2. Click "🔊 Sys Audio" button
3. Copy the **Terminal** output (not DevTools)
4. Paste here so we can see exactly what's happening

The logs will tell us:
- Whether desktopCapturer.getSources() is succeeding or failing
- How many sources are being returned
- What exact error message is returned if permission is denied
