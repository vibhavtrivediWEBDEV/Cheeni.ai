# CSP Fix - Resume Extraction via IPC

## Problem
**Content Security Policy (CSP)** in the renderer process blocks external API calls:
```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self'">
```

This CSP prevents `fetch()` calls to any external URL (localhost or deployed), causing:
- ❌ `fetch('http://localhost:3001/api/resumeextract')` → CSP Error
- ❌ `fetch('https://smarty-ai-ten.vercel.app/api/resumeextract')` → CSP Error

## Root Cause
CSP only applies to **renderer processes** (webContents), not the main process.
Deploying the API to Vercel won't fix this because the CSP still blocks renderer from making external requests.

## Solution: IPC-based Architecture

### Architecture Flow
```
Renderer (onboarding.html)
    ↓ User uploads file
    ↓ Read file as ArrayBuffer
    ↓ Convert to base64 buffer
    ↓ IPC: extractResumeBuffer()
    ↓
Main Process
    ↓ Receives file data
    ↓ Creates temp file
    ↓ Calls external API (FormData)
    ↓ Returns result
    ↓ IPC response
    ↓
Renderer
    ↓ Receives extracted data
    ↓ Updates UI
```

### Why This Works
1. **Main process has no CSP restrictions** - Can make any HTTP request
2. **Renderer only talks to main process via IPC** - Secure and CSP-compliant
3. **File transfer via base64** - Works across IPC boundary
4. **Temporary files cleaned up** - No leftover files

## Implementation Details

### 1. Main Process (`main.js`)

```javascript
const FormData = require('form-data');
const axios = require('axios');

ipcMain.handle('extract-resume-buffer', async (event, fileData) => {
  try {
    // Convert base64 buffer back to buffer
    const buffer = Buffer.from(fileData.buffer, 'base64');
    
    // Create temporary file
    const tempFilePath = path.join(app.getPath('temp'), `resume-${Date.now()}-${fileData.name}`);
    fs.writeFileSync(tempFilePath, buffer);
    
    // Create form data
    const form = new FormData();
    form.append('resume', fs.createReadStream(tempFilePath), {
      filename: fileData.name,
      contentType: fileData.type
    });

    // Make API call (NO CSP restrictions here!)
    const response = await axios.post('https://smarty-ai-ten.vercel.app/api/resumeextract', form, {
      headers: {
        ...form.getHeaders(),
        'Accept': 'application/json'
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      timeout: 30000
    });

    // Clean up
    fs.unlinkSync(tempFilePath);
    
    return { ok: true, data: response.data };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});
```

### 2. Preload Script (`preload.js`)

```javascript
contextBridge.exposeInMainWorld('overlayAPI', {
  extractResumeBuffer: async (fileData) => {
    return await ipcRenderer.invoke('extract-resume-buffer', fileData);
  }
});
```

### 3. Renderer (`onboarding.html`)

```javascript
async function extractResume(file) {
  // Read file as ArrayBuffer
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  
  // Send to main process via IPC
  const result = await window.overlayAPI.extractResumeBuffer({
    name: file.name,
    type: file.type,
    buffer: buffer.toString('base64')
  });
  
  if (!result.ok) {
    throw new Error(result.error);
  }
  
  extractedProfile = result.data;
  // Update UI...
}
```

## Key Changes

### Before (CSP-blocked)
```javascript
// ❌ Renderer tries to call API directly
const response = await fetch('https://smarty-ai-ten.vercel.app/api/resumeextract', {
  method: 'POST',
  body: formData
});
```

**Error:**
```
Refused to connect to 'https://smarty-ai-ten.vercel.app/api/resumeextract' 
because it violates the following Content Security Policy directive: 
"default-src 'self'"
```

### After (IPC-based)
```javascript
// ✅ Renderer talks to main process
const result = await window.overlayAPI.extractResumeBuffer({
  name: file.name,
  type: file.type,
  buffer: buffer.toString('base64')
});
```

**Success:**
- Renderer → IPC → Main process → External API → Main process → IPC → Renderer
- No CSP violations
- Works with any external URL

## Benefits

### 1. **CSP-Compliant**
- Renderer never makes direct network requests
- All external calls from main process (no CSP)
- Security maintained

### 2. **Flexible API URLs**
Change API URL in one place (`main.js`):
```javascript
const API_URL = 'https://smarty-ai-ten.vercel.app/api/resumeextract';
// Or: 'http://localhost:3001/api/resumeextract'
// Or: 'https://api.yourdomain.com/v1/resumeextract'
```

### 3. **Better Error Handling**
All errors handled in main process:
```javascript
try {
  const response = await axios.post(...);
  return { ok: true, data: response.data };
} catch (error) {
  return { ok: false, error: error.response?.data?.error || error.message };
}
```

### 4. **No CSP Changes Needed**
Keep strict CSP:
```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self'">
```

### 5. **Production-Ready**
- Works in development (localhost)
- Works in production (deployed API)
- No code changes needed between environments

## File Structure

```
invisible-overlay/
├── main.js
│   └── ipcMain.handle('extract-resume-buffer')  ← Makes API call
├── preload.js
│   └── extractResumeBuffer()                    ← IPC bridge
└── public/
    └── onboarding.html
        └── extractResume()                      ← Calls IPC
```

## Testing

### 1. Test Locally
```bash
# If you want to test with localhost API
# Change URL in main.js to: 'http://localhost:3001/api/resumeextract'
npm start
```

### 2. Test Production
```bash
# With deployed API (default)
npm start
```

### 3. Debug Logs
Main process logs:
```
📄 Extracting resume: resume.pdf
✅ Resume extracted successfully
```

Error logs:
```
❌ Resume extraction failed: Network Error
```

## Comparison: Renderer vs Main Process

| Aspect | Renderer (Old) | Main Process (New) |
|--------|---------------|-------------------|
| CSP | ❌ Blocks external calls | ✅ No restrictions |
| Security | ❌ Renderer has network access | ✅ Renderer isolated |
| Flexibility | ❌ Hardcoded URL | ✅ Easy URL changes |
| Error Handling | ❌ Renderer-side | ✅ Centralized |
| Network Access | ❌ Blocked by CSP | ✅ Full access |

## Alternative (Not Recommended)

### Quick Fix: Relax CSP
```html
<meta http-equiv="Content-Security-Policy" 
      content="default-src 'self'; connect-src 'self' https://smarty-ai-ten.vercel.app;">
```

**Problems:**
- ❌ Security risk (renderer has network access)
- ❌ Must update CSP for each API change
- ❌ Doesn't scale for multiple APIs
- ❌ Different CSP for dev vs production

## Production Build

### Package.json
```json
{
  "dependencies": {
    "axios": "^1.20.0",
    "form-data": "^4.0.0"
  }
}
```

### Dependencies
```bash
npm install axios form-data
```

### Build
```bash
npm run build:mac
# or
npm run build:win
```

## Security Best Practices

### ✅ What We Do
1. **Renderer isolated** - No direct network access
2. **IPC whitelist** - Only exposed APIs in preload
3. **Context isolation** - `contextIsolation: true`
4. **No nodeIntegration** - Renderer can't access Node.js
5. **Strict CSP** - `default-src 'self'`

### ❌ What We Avoid
1. ❌ Relaxing CSP for external URLs
2. ❌ Giving renderer network access
3. ❌ Disabling context isolation
4. ❌ Using `nodeIntegration: true`
5. ❌ Hardcoding API URLs in renderer

## Summary

**Problem:** CSP blocks renderer from calling external APIs

**Solution:** Move API calls to main process via IPC

**Result:** 
- ✅ CSP-compliant
- ✅ Works with any API URL
- ✅ Production-ready
- ✅ Secure architecture
- ✅ Easy to maintain

**Key Takeaway:** In Electron, always make external API calls from the main process, not the renderer. This architectural pattern ensures security and bypasses CSP restrictions without compromising the app's security model.
