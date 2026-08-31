/**
 * Invisible Overlay - Main Process
 * Production-ready Electron application with one overlay window per display
 * Each screen gets its own independent overlay window with GLM-5 chat integration
 */

const { app, BrowserWindow, screen, ipcMain, systemPreferences, desktopCapturer, shell, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const FormData = require('form-data');
const axios = require('axios');
const { spawn } = require('child_process');
const { chatWithGLM, testConnection } = require('./chat-service');
const { captureDisplay, captureAllDisplays } = require('./src/services/screenshotService');
const { registerSystemAudioIPC, getSystemAudioCapture } = require('./system-audio-capture');

// Load environment variables from .env file
// In production, .env is in resources folder (outside ASAR)
const envPath = app.isPackaged 
  ? path.join(process.resourcesPath, '.env')
  : path.join(__dirname, '.env');

console.log('📁 Loading .env from:', envPath);

// Manually parse .env file (dotenv doesn't work well with ASAR)
try {
  if (fs.existsSync(envPath)) {
    const envFile = fs.readFileSync(envPath, 'utf8');
    envFile.split('\n').forEach(line => {
      const trimmed = line.trim();
      // Skip comments and empty lines
      if (!trimmed || trimmed.startsWith('#')) return;
      
      const [key, ...valueParts] = trimmed.split('=');
      const value = valueParts.join('=').trim();
      
      if (key && value) {
        process.env[key.trim()] = value;
        console.log(`✅ Loaded env var: ${key.trim()}`);
      }
    });
    console.log('✅ .env file loaded successfully');
  } else {
    console.error('❌ .env file not found at:', envPath);
  }
} catch (error) {
  console.error('❌ Error loading .env:', error.message);
}

// Window size constraints for auto-resize
const MIN_WIDTH = 500;
const MIN_HEIGHT = 56;
const MAX_WIDTH = 520;
const MAX_HEIGHT = 800;

const MEETING_SHORTCUTS = {
  'CommandOrControl+S': 'screenshot',
  'CommandOrControl+Shift+M': 'microphone',
  'CommandOrControl+Shift+A': 'system-audio',
  'CommandOrControl+Left': 'move-left',
  'CommandOrControl+Right': 'move-right',
  'CommandOrControl+Up': 'opacity-up',
  'CommandOrControl+Down': 'opacity-down',
  'CommandOrControl+-': 'compact',
  'CommandOrControl+=': 'expand'
};

let whisperWorker = null;
let whisperWorkerOutput = '';
let whisperRequestId = 0;
const whisperRequests = new Map();

function getPythonExecutable() {
  const candidates = [
    '/usr/bin/python3',
    path.join(__dirname, '.venv', 'bin', 'python3')
  ];
  return candidates.find(candidate => fs.existsSync(candidate));
}

function getWhisperWorker() {
  if (whisperWorker && !whisperWorker.killed) return whisperWorker;

  const pythonExecutable = getPythonExecutable();
  if (!pythonExecutable) throw new Error('Python 3 was not found for Whisper transcription.');

  const scriptPath = __dirname.includes('.asar')
    ? __dirname.replace('.asar', '.asar.unpacked') + '/scripts/transcribe_worker.py'
    : path.join(__dirname, 'scripts', 'transcribe_worker.py');

  whisperWorker = spawn(pythonExecutable, [scriptPath], { stdio: ['pipe', 'pipe', 'pipe'] });
  whisperWorker.stdout.on('data', (data) => {
    whisperWorkerOutput += data.toString();
    const lines = whisperWorkerOutput.split('\n');
    whisperWorkerOutput = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const result = JSON.parse(line);
        if (result.status === 'ready') {
          console.log('✅ Whisper worker ready');
          continue;
        }
        const request = whisperRequests.get(result.id);
        if (request) {
          whisperRequests.delete(result.id);
          request.resolve(result);
        }
      } catch (error) {
        console.error('❌ Invalid Whisper worker response:', line);
      }
    }
  });
  whisperWorker.stderr.on('data', data => console.error('Whisper:', data.toString().trim()));
  whisperWorker.on('error', (error) => {
    console.error('❌ Whisper worker error:', error.message);
    for (const request of whisperRequests.values()) request.reject(error);
    whisperRequests.clear();
  });
  whisperWorker.on('exit', (code) => {
    whisperWorker = null;
    const error = new Error(`Whisper worker exited (code ${code})`);
    for (const request of whisperRequests.values()) request.reject(error);
    whisperRequests.clear();
  });
  return whisperWorker;
}

function transcribeWithWorker(tempFile, format, language) {
  return new Promise((resolve, reject) => {
    const worker = getWhisperWorker();
    const id = ++whisperRequestId;
    whisperRequests.set(id, { resolve, reject });
    worker.stdin.write(`${JSON.stringify({ id, path: tempFile, format, language })}\n`);
  });
}

/**
 * CRITICAL: Hide from Dock to make overlay visible on fullscreen Spaces
 * Without this, macOS won't allow regular Dock apps to render over exclusive fullscreen Spaces
 */
if (process.platform === 'darwin') {
  app.dock.hide();
}

// Store all overlay windows (one per display)
const overlayWindows = new Map(); // Map<displayId, BrowserWindow>
const focusIntervals = new Map(); // Map<displayId, intervalId>
let systemAudioStopPromise = null;

function stopActiveSystemAudio(reason) {
  if (systemAudioStopPromise) return systemAudioStopPromise;

  console.log(`🛑 System audio cleanup: ${reason}`);
  systemAudioStopPromise = Promise.resolve(getSystemAudioCapture().stopCapture())
    .catch((error) => {
      console.error('❌ System audio cleanup failed:', error);
      return { success: false, error: error.message };
    })
    .finally(() => {
      systemAudioStopPromise = null;
    });

  return systemAudioStopPromise;
}

const CAPTURE_PROTECTION_SUPPORTED = process.platform === 'darwin' || process.platform === 'win32';

function enforcePrivacyProtection(win) {
  if (win.isDestroyed()) return;

  // Electron maps this to NSWindowSharingNone on macOS and
  // WDA_EXCLUDEFROMCAPTURE on Windows.
  win.setContentProtection(true);
}

/**
 * Creates an overlay window for a specific display
 * @param {Object} display - The display object from screen.getAllDisplays()
 */
function createOverlayWindow(display) {
  const { id, bounds } = display;
  
  /**
   * Calculate window position (top-right corner of the display)
   * Compact Cheeni UI
   */
  const windowWidth = 420;
  const windowHeight = 480; // Compact size
  const paddingX = 30; // Padding from right edge
  const paddingY = 80; // Padding from top edge
  
  const windowX = bounds.x + bounds.width - windowWidth - paddingX;
  const windowY = bounds.y + paddingY;

  /**
   * Main BrowserWindow Configuration
   */
  const win = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: windowX,
    y: windowY,
    frame: false,            // Frameless window (no title bar)
    transparent: true,       // Transparent background for overlay effect
    alwaysOnTop: true,       // Always stay on top of other windows
    skipTaskbar: true,       // Hide from taskbar
    resizable: true,         // Allow window resizing
    hasShadow: false,        // Disable shadow for cleaner look
    minimizable: false,      // Disable minimize
    maximizable: false,      // Disable maximize
    fullscreenable: false,   // Disable fullscreen
    // REMOVED type: 'panel' - was too aggressive, covered everything
    webPreferences: {
      nodeIntegration: false,        // Security: Disable Node.js integration
      contextIsolation: true,        // Security: Isolate JS contexts
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: [`displayId=${id}`] // Pass display ID to renderer
    }
  });

  /**
   * Set the strongest always-on-top level
   * Ensures Cheeni stays above normal applications (browsers, Zoom, Meet, VS Code, etc.)
   */
  win.setAlwaysOnTop(true, 'screen-saver');
  enforcePrivacyProtection(win);

  /**
   * macOS: EXTREME always-on-top for full-screen apps
   */
  if (process.platform === 'darwin') {
    // Set always-on-top with highest level
    win.setAlwaysOnTop(true, 'screen-saver');
    
    // Make visible on all workspaces including full-screen apps.
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setHiddenInMissionControl(true);
    win.excludedFromShownWindowsMenu = true;
    win.setMinimizable(false);
    win.setFullScreenable(false);
    
    // Force window to top on ready
    win.once('ready-to-show', () => {
      enforcePrivacyProtection(win);
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      win.show();
      win.focus(); // Force focus to bring to front
      win.moveTop();
    });
  }

  /**
   * Load the appropriate UI based on user configuration
   * Check for onboarding OR resume upload
   */
  checkOnboardingStatus().then(onboarded => {
    // CHECK: Resume exists?
    const profilePath = path.join(app.getPath('userData'), 'profile.json');
    const hasResume = fs.existsSync(profilePath);
    
    console.log('📊 Onboarding status:', onboarded);
    console.log('📄 Resume uploaded:', hasResume);
    
    if (onboarded && hasResume) {
      // Load main chat UI ONLY if resume exists
      win.loadFile(path.join(__dirname, 'public', 'index-stt-only.html'));
    } else {
      // Load UNIFIED SINGLE-WINDOW ONBOARDING FLOW
      // Permissions → Resume → Language → Job Description → Chat
      win.loadFile(path.join(__dirname, 'public', 'onboarding.html'));
    }
  });

  /**
   * Instant re-assertion on blur — ALL platforms, not just macOS
   * This ensures overlay snaps back on top immediately when focus changes
   */
  win.on('blur', () => {
    if (win.isDestroyed()) return;
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.showInactive(); // Brings to top without stealing focus
    
    // macOS-specific: Also re-assert workspace visibility
    if (process.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
  });
  
  /**
   * Re-assert when window is shown
   */
  win.on('show', () => {
    if (win.isDestroyed()) return;
    enforcePrivacyProtection(win);
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    
    if (process.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
  });

  /**
   * Fallback periodic re-assertion (every 250ms)
   * Ensures overlay stays on top of fullscreen apps
   */
  const focusInterval = setInterval(() => {
    if (win.isDestroyed()) {
      clearInterval(focusInterval);
      return;
    }
    
    // Re-apply always-on-top
    win.setAlwaysOnTop(true, 'screen-saver');
    win.showInactive();
    
    // macOS-specific: Re-assert workspace visibility
    if (process.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
  }, 250); // Reduced from 1000ms for faster response

  /**
   * Development mode: Open DevTools for debugging
   */
  // Detached DevTools are a separate, unprotected window and can expose notes.
  // They must be explicitly enabled for local debugging only.
  if (!app.isPackaged && process.env.CHEENI_OPEN_DEVTOOLS === '1') {
    win.webContents.openDevTools({ mode: 'detach' });
  }

  /**
   * Cleanup when window is closed
   */
  win.on('closed', () => {
    clearInterval(focusInterval);
    overlayWindows.delete(id);
    void stopActiveSystemAudio('overlay window closed');
  });

  /**
   * Store the window in our Map
   */
  overlayWindows.set(id, win);
  
  console.log(`Created overlay window for display ${id} at position (${windowX}, ${windowY})`);
  
  return win;
}

/**
 * Auto-resize window based on content
 * DISABLED: Window size is now fixed
 */
ipcMain.handle('auto-resize', (event, { width, height }) => {
  // DISABLED: Auto-resize removed - window size is fixed
  console.log('Auto-resize disabled - keeping fixed window size');
  return { success: true, disabled: true };
});

ipcMain.handle('set-window-mode', (event, mode) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || !['compact', 'expand'].includes(mode)) {
    return { success: false, error: 'Invalid window mode' };
  }

  const target = mode === 'compact'
    ? { width: MIN_WIDTH, height: MIN_HEIGHT }
    : { width: MAX_WIDTH, height: MAX_HEIGHT };
  const current = win.getBounds();
  const { workArea } = screen.getDisplayMatching(current);
  const width = Math.min(target.width, workArea.width);
  const height = Math.min(target.height, workArea.height);
  const rightEdge = current.x + current.width;

  win.setBounds({
    x: Math.max(workArea.x, Math.min(rightEdge - width, workArea.x + workArea.width - width)),
    y: Math.max(workArea.y, Math.min(current.y, workArea.y + workArea.height - height)),
    width,
    height
  }, true);

  return { success: true, mode, width, height };
});

ipcMain.handle('set-window-side', (event, side) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || !['left', 'right'].includes(side)) {
    return { success: false, error: 'Invalid window side' };
  }

  const current = win.getBounds();
  const { workArea } = screen.getDisplayMatching(current);
  const x = side === 'left'
    ? workArea.x
    : workArea.x + workArea.width - current.width;
  const y = Math.max(workArea.y, Math.min(current.y, workArea.y + workArea.height - current.height));

  win.setPosition(x, y, true);
  return { success: true, side, x, y };
});

ipcMain.handle('set-window-opacity', (event, opacity) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const normalizedOpacity = Math.max(0.2, Math.min(1, Number(opacity)));
  if (!win || win.isDestroyed() || !Number.isFinite(normalizedOpacity)) {
    return { success: false, error: 'Invalid window opacity' };
  }

  win.setOpacity(normalizedOpacity);
  return { success: true, opacity: normalizedOpacity };
});

function registerMeetingShortcuts() {
  Object.entries(MEETING_SHORTCUTS).forEach(([accelerator, action]) => {
    const registered = globalShortcut.register(accelerator, () => {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      const targetWindow = focusedWindow && [...overlayWindows.values()].includes(focusedWindow)
        ? focusedWindow
        : [...overlayWindows.values()].find(win => !win.isDestroyed());
      targetWindow?.webContents.send('shortcut-action', action);
    });

    if (registered) {
      console.log(`⌨️ Registered ${accelerator} → ${action}`);
    } else {
      console.error(`❌ Could not register shortcut: ${accelerator}`);
    }
  });
}

/**
 * Create overlay windows for all currently connected displays
 */
function createOverlaysForAllDisplays() {
  const displays = screen.getAllDisplays();
  
  console.log(`Found ${displays.length} display(s)`);
  
  displays.forEach(display => {
    // Only create if not already exists
    if (!overlayWindows.has(display.id)) {
      createOverlayWindow(display);
    }
  });
}

/**
 * Close the overlay window for a specific display
 * @param {number} displayId - The ID of the display
 */
function closeOverlayWindow(displayId) {
  if (overlayWindows.has(displayId)) {
    const win = overlayWindows.get(displayId);
    
    if (!win.isDestroyed()) {
      win.close();
    }
    
    overlayWindows.delete(displayId);
    console.log(`Closed overlay window for display ${displayId}`);
  }
}

/**
 * Close all overlay windows
 */
function closeAllOverlayWindows() {
  overlayWindows.forEach((win, displayId) => {
    if (!win.isDestroyed()) {
      win.close();
    }
  });
  
  overlayWindows.clear();
  console.log('Closed all overlay windows');
}

/**
 * Check if user has completed onboarding
 * @returns {Promise<boolean>} - True if onboarded
 */
async function checkOnboardingStatus() {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'settings.json');
    if (fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      return settings.onboarded === true;
    }
    return false;
  } catch (error) {
    console.error('Error checking onboarding:', error.message);
    return false;
  }
}

/**
 * Setup display event handlers
 */
function setupDisplayEventHandlers() {
  /**
   * Handle display added
   */
  screen.on('display-added', (event, newDisplay) => {
    console.log(`Display added: ${newDisplay.id}`);
    createOverlayWindow(newDisplay);
  });

  /**
   * Handle display removed
   */
  screen.on('display-removed', (event, oldDisplay) => {
    console.log(`Display removed: ${oldDisplay.id}`);
    closeOverlayWindow(oldDisplay.id);
  });

  /**
   * Handle display metrics changed (resolution, position, etc.)
   */
  screen.on('display-metrics-changed', (event, display, changedMetrics) => {
    console.log(`Display ${display.id} metrics changed:`, changedMetrics);
    
    // Update the window position if it exists
    if (overlayWindows.has(display.id)) {
      const win = overlayWindows.get(display.id);
      
      if (!win.isDestroyed()) {
        // Recalculate position on the display
        const { bounds } = display;
        const windowWidth = 420;
        const windowHeight = 300;
        const paddingX = 30;
        const paddingY = 80;
        
        const newX = bounds.x + bounds.width - windowWidth - paddingX;
        const newY = bounds.y + paddingY;
        
        // Update window position
        win.setBounds({
          x: newX,
          y: newY,
          width: windowWidth,
          height: windowHeight
        });
        
        // Re-apply always-on-top after position change
        win.setAlwaysOnTop(true, 'screen-saver');
      }
    }
  });
}

/**
 * IPC Handlers for communication with renderer
 */
function setupIPCHandlers() {
  // Register system audio capture IPC handlers
  registerSystemAudioIPC();

  ipcMain.handle('get-privacy-status', () => ({
    requested: true,
    supported: CAPTURE_PROTECTION_SUPPORTED,
    platform: process.platform,
    mode: process.platform === 'darwin' ? 'best-effort' :
      CAPTURE_PROTECTION_SUPPORTED ? 'native' : 'unsupported',
    warning: process.platform === 'darwin'
      ? 'Some ScreenCaptureKit-based apps can capture protected windows. Test the meeting app and share a specific window instead of the entire display.'
      : null
  }));
  
  // Get all displays information
  ipcMain.handle('get-displays', () => {
    return screen.getAllDisplays();
  });
  
  // Get current display ID for a window
  ipcMain.handle('get-display-id', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    for (const [displayId, window] of overlayWindows) {
      if (window === win) {
        return displayId;
      }
    }
    return null;
  });
  
  // Close all overlay windows
  ipcMain.handle('close-window', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    await stopActiveSystemAudio('close button clicked');
    if (win && !win.isDestroyed()) win.close();
    return { success: true };
  });

  ipcMain.handle('close-all', async () => {
    await stopActiveSystemAudio('close all requested');
    closeAllOverlayWindows();
    return { success: true };
  });

  /**
   * Permission Handlers
   * Manage macOS permissions for microphone, screen, and system audio
   */
  
  // Get macOS version
  ipcMain.handle('get-macos-version', async () => {
    const version = process.getSystemVersion();
    console.log('macOS version:', version);
    return version;
  });
  
  // Request microphone permission
  ipcMain.handle('request-microphone-permission', async () => {
    try {
      const status = systemPreferences.getMediaAccessStatus('microphone');
      console.log('Microphone status:', status);
      
      if (status === 'granted') {
        return { granted: true };
      }
      
      // Request permission
      const result = await systemPreferences.askForMediaAccess('microphone');
      return { granted: result };
    } catch (error) {
      console.error('Microphone permission error:', error);
      return { granted: false, error: error.message };
    }
  });
  
  // Check microphone permission
  ipcMain.handle('check-microphone-permission', async () => {
    const status = systemPreferences.getMediaAccessStatus('microphone');
    return { granted: status === 'granted' };
  });
  
  // Check screen recording permission
  ipcMain.handle('check-screen-permission', async () => {
    let status = systemPreferences.getMediaAccessStatus('screen');

    if (status !== 'granted') {
      try {
        await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width: 1, height: 1 }
        });
      } catch (error) {
        console.log('Screen Recording permission request:', error.message);
      }

      status = systemPreferences.getMediaAccessStatus('screen');
      if (status !== 'granted') {
        await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
      }
    }

    return { granted: status === 'granted', status };
  });
  
  // Request system audio permission (Core Audio Tap)
  ipcMain.handle('request-system-audio-permission', async () => {
    try {
      // Check macOS version first
      const version = process.getSystemVersion();
      const [major, minor] = version.split('.').map(Number);
      
      if (major < 14 || (major === 14 && minor < 4)) {
        return { 
          granted: false, 
          error: 'System audio capture requires macOS 14.4 or later' 
        };
      }
      
      // Initialize system audio capture
      const { getSystemAudioCapture } = require('./system-audio-capture');
      const audioCapture = getSystemAudioCapture();
      
      // Check if system audio capture is available
      const available = audioCapture.isAvailable();
      if (!available) {
        return { 
          granted: false, 
          error: 'Core Audio Tap not available. Ensure macOS 14.4+ and Swift installed.' 
        };
      }
      
      // System audio doesn't need explicit permission request
      // Core Audio Tap will trigger system dialog when first used
      return { granted: true };
    } catch (error) {
      console.error('System audio permission error:', error);
      return { granted: false, error: error.message };
    }
  });
  
  // Check all permissions at once
  ipcMain.handle('check-all-permissions', async () => {
    const micStatus = systemPreferences.getMediaAccessStatus('microphone');
    const screenStatus = systemPreferences.getMediaAccessStatus('screen');
    
    const version = process.getSystemVersion();
    const [major, minor] = version.split('.').map(Number);
    const systemAudioSupported = major > 14 || (major === 14 && minor >= 4);
    
    return {
      microphone: micStatus === 'granted',
      screen: screenStatus === 'granted',
      systemAudio: systemAudioSupported, // Can be checked when actually used
      macosVersion: version,
      systemAudioSupported
    };
  });
  
  // Open System Settings for screen recording permission
  ipcMain.on('open-system-settings', () => {
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
  });

  /**
   * GLM-5 Chat Handler
   * Sends user message to GLM-5 and returns AI response
   * BLOCKS if no resume uploaded
   */
  ipcMain.handle('glm-chat', async (event, data) => {
    try {
      const { message, conversationHistory, language } = data;
      
      // CHECK: Resume uploaded?
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      if (!fs.existsSync(profilePath)) {
        console.error('❌ BLOCKED: No resume uploaded');
        return { 
          success: false, 
          error: 'NO_RESUME',
          message: 'Please upload your resume first to provide context for interview practice.'
        };
      }
      
      console.log('📋 GLM Chat Handler:');
      console.log('   User message:', message.substring(0, 100));
      console.log('   History length:', conversationHistory ? conversationHistory.length : 0);
      console.log('   Language:', language || 'en');
      
      const response = await chatWithGLM(message, conversationHistory, language);
      
      console.log('✅ GLM Response:', response.substring(0, 100));
      
      return { success: true, response };
    } catch (error) {
      console.error('❌ GLM-5 chat error:', error.message);
      return { success: false, error: error.message };
    }
  });

  /**
   * Screenshot Handler
   * Captures screenshot of specific display or current display
   */
  ipcMain.handle('capture-screenshot', async (event, displayId) => {
    try {
      // If no displayId provided, get the display for this window
      if (!displayId) {
        const win = BrowserWindow.fromWebContents(event.sender);
        for (const [id, window] of overlayWindows) {
          if (window === win) {
            displayId = id;
            break;
          }
        }
      }

      const imageData = await captureDisplay(displayId);
      return { success: true, imageData };
    } catch (error) {
      console.error('Screenshot error:', error.message);
      return { success: false, error: error.message };
    }
  });

  /**
   * Profile Storage Handlers
   * Manages resume data and job description in userData directory
   */
  
  // Check if user has completed onboarding
  ipcMain.handle('check-onboarding', async () => {
    try {
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      if (fs.existsSync(settingsPath)) {
        const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
        return { onboarded: settings.onboarded || false };
      }
      return { onboarded: false };
    } catch (error) {
      console.error('Error checking onboarding:', error.message);
      return { onboarded: false };
    }
  });

  // Save profile data (from resume extraction)
  ipcMain.handle('save-profile', async (event, profileData) => {
    try {
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      fs.writeFileSync(profilePath, JSON.stringify(profileData, null, 2), 'utf8');
      console.log('✅ Profile saved to:', profilePath);
      return { success: true };
    } catch (error) {
      console.error('Error saving profile:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Load profile data
  ipcMain.handle('load-profile', async () => {
    try {
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      if (fs.existsSync(profilePath)) {
        const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
        return { success: true, profile };
      }
      return { success: false, error: 'No profile found' };
    } catch (error) {
      console.error('Error loading profile:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Save job description
  ipcMain.handle('save-jd', async (event, jdText) => {
    try {
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      fs.writeFileSync(jdPath, jdText, 'utf8');
      console.log('✅ Job description saved to:', jdPath);
      return { success: true };
    } catch (error) {
      console.error('Error saving JD:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Load job description
  ipcMain.handle('load-jd', async () => {
    try {
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      if (fs.existsSync(jdPath)) {
        const jd = fs.readFileSync(jdPath, 'utf8');
        return { success: true, jd };
      }
      return { success: false, error: 'No job description found' };
    } catch (error) {
      console.error('Error loading JD:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Mark onboarding as complete
  ipcMain.handle('complete-onboarding', async () => {
    try {
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      const settings = { onboarded: true, completedAt: new Date().toISOString() };
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
      console.log('✅ Onboarding completed');
      return { success: true };
    } catch (error) {
      console.error('Error completing onboarding:', error.message);
      return { success: false, error: error.message };
    }
  });
  
  /**
   * Upload Resume Handler
   * Extracts resume content and saves to profile.json
   */
  ipcMain.handle('upload-resume', async (event, uint8Array, filename) => {
    try {
      console.log('📄 Processing resume:', filename);
      
      // Convert Uint8Array to Buffer
      const buffer = Buffer.from(uint8Array);
      
      // Create temporary file
      const tempDir = app.getPath('temp');
      const tempFilePath = path.join(tempDir, `resume-${Date.now()}-${filename}`);
      fs.writeFileSync(tempFilePath, buffer);
      
      // Create form data
      const FormData = require('form-data');
      const form = new FormData();
      form.append('resume', fs.createReadStream(tempFilePath), {
        filename: filename,
        contentType: 'application/pdf'
      });
      
      // Call WORKING API
      const response = await axios.post('https://smarty-ai-ten.vercel.app/api/resumeextract', form, {
        headers: {
          ...form.getHeaders(),
          'Accept': 'application/json'
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 30000
      });
      
      // Clean up temporary file
      fs.unlinkSync(tempFilePath);
      
      if (response.data && response.data.success !== false) {
        // Save to profile.json
        const profilePath = path.join(app.getPath('userData'), 'profile.json');
        const profileData = {
          uploadedAt: new Date().toISOString(),
          filename: filename,
          resumeText: response.data.text || response.data.resumeText || '',
          name: response.data.name || response.data.profile?.name || '',
          profile: response.data.profile || response.data.data || {}
        };
        
        fs.writeFileSync(profilePath, JSON.stringify(profileData, null, 2), 'utf8');
        console.log('✅ Resume saved to:', profilePath);
        console.log('📝 Extracted name:', profileData.name);
        
        return { success: true, name: profileData.name };
      } else {
        throw new Error(response.data?.error || 'Extraction failed');
      }
    } catch (error) {
      console.error('❌ Resume upload error:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Get stored profile and JD
  ipcMain.handle('get-stored-profile', async () => {
    try {
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      
      let profile = null;
      let jobDescription = null;
      
      if (fs.existsSync(profilePath)) {
        profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
      }
      
      if (fs.existsSync(jdPath)) {
        jobDescription = fs.readFileSync(jdPath, 'utf8');
      }
      
      return { ok: true, profile, jobDescription };
    } catch (error) {
      console.error('Error loading stored profile:', error.message);
      return { ok: false, error: error.message };
    }
  });

  // Clear profile (for reset)
  ipcMain.handle('clear-profile', async () => {
    try {
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      
      if (fs.existsSync(profilePath)) {
        fs.unlinkSync(profilePath);
      }
      
      if (fs.existsSync(jdPath)) {
        fs.unlinkSync(jdPath);
      }
      
      if (fs.existsSync(settingsPath)) {
        fs.unlinkSync(settingsPath);
      }
      
      console.log('✅ Profile cleared');
      return { ok: true };
    } catch (error) {
      console.error('Error clearing profile:', error.message);
      return { ok: false, error: error.message };
    }
  });

  /**
   * Native macOS Speech Recognition Handlers
   * SIMPLE APPROACH: Use Python SpeechRecognition with proper timeout
   * Proven to work, no complex compilation
   */
  
  // STT state
  let sttProcess = null;
  let dictationActive = false;
  
  // Start native macOS speech recognition (Python-based)
  ipcMain.handle('stt-start-native', async (event) => {
    console.log('\n========================================');
    console.log('🎙️ STT START HANDLER CALLED');
    console.log('========================================');
    
    try {
      if (dictationActive) {
        console.warn('⚠️ Speech recognition already active');
        return { success: false, error: 'Already listening' };
      }
      
      console.log('🎙️ Creating Python script...');
      
      // Python script using sounddevice + direct Google API
      // Bypasses FLAC converter issue
      const pythonScript = `
import sounddevice as sd
import vosk
import sys
import json
import signal
import os
import numpy as np
import queue

# Suppress audio errors
os.environ['SDL_AUDIODRIVER'] = 'dummy'

def signal_handler(sig, frame):
    print(json.dumps({"status": "stopped"}), flush=True)
    sys.exit(0)

signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)

VOSK_MODEL_PATH = "/tmp/vosk-model-small-en-us-0.15"

def recognize_with_vosk(audio_queue, sample_rate=16000):
    """Continuous recognition using Vosk"""
    try:
        # Load Vosk model
        if not os.path.exists(VOSK_MODEL_PATH):
            print(json.dumps({"error": "fatal", "message": "Vosk model not found"}), flush=True)
            return
        
        model = vosk.Model(VOSK_MODEL_PATH)
        recognizer = vosk.KaldiRecognizer(model, sample_rate)
        
        print(json.dumps({"debug": "Vosk model loaded successfully"}), flush=True)
        
        while True:
            data = audio_queue.get()
            if recognizer.AcceptWaveform(data):
                result = json.loads(recognizer.Result())
                text = result.get('text', '').strip()
                if text:
                    print(json.dumps({"transcript": text, "isFinal": True}), flush=True)
            else:
                # Partial result
                result = json.loads(recognizer.PartialResult())
                partial = result.get('partial', '').strip()
                if partial:
                    print(json.dumps({"transcript": partial, "isFinal": False}), flush=True)
                    
    except Exception as e:
        print(json.dumps({"error": "vosk_error", "message": str(e)}), flush=True)


try:
    print(json.dumps({"status": "listening"}), flush=True)
    print(json.dumps({"debug": "Initializing Vosk..."}), flush=True)
    
    sample_rate = 16000
    
    # Audio queue for Vosk
    audio_queue = queue.Queue()
    
    # Start Vosk recognizer thread
    import threading
    vosk_thread = threading.Thread(target=recognize_with_vosk, args=(audio_queue, sample_rate))
    vosk_thread.daemon = True
    vosk_thread.start()
    
    print(json.dumps({"debug": "Vosk thread started, listening..."}), flush=True)
    
    # Audio callback
    def audio_callback(indata, frames, time, status):
        if status:
            print(json.dumps({"debug": f"Audio status: {status}"}), flush=True)
        audio_queue.put(bytes(indata[:, 0] * 32767))  # Convert to int16 bytes
    
    # Stream audio continuously
    with sd.InputStream(samplerate=sample_rate, channels=1, dtype='float32', 
                        blocksize=8000, callback=audio_callback):
        print(json.dumps({"debug": "Audio stream active, speak now..."}), flush=True)
        
        while True:
            sd.sleep(100)  # Keep stream alive
                
except Exception as e:
    print(json.dumps({"error": "fatal", "message": str(e)}), flush=True)
    sys.exit(1)
`;
      
      dictationActive = true;
      
      const { spawn } = require('child_process');
      // Use full path for GUI app (no PATH inheritance)
      sttProcess = spawn('/usr/bin/python3', ['-c', pythonScript], {
        stdio: ['ignore', 'pipe', 'pipe']
      });
      
      sttProcess.stdout.on('data', (data) => {
        try {
          const lines = data.toString().trim().split('\n');
          lines.forEach(line => {
            if (!line.startsWith('{')) return; // Skip non-JSON
            
            try {
              const message = JSON.parse(line);
              console.log('🐍 Python:', message);
              
              // Send ALL messages to renderer (including debug)
              event.sender.send('stt-status', message);
              
              // Also handle specific cases
              if (message.transcript) {
                console.log('📝 Speech recognized:', message.transcript);
                event.sender.send('stt-transcript', {
                  transcript: message.transcript,
                  isFinal: true
                });
              } else if (message.error) {
                event.sender.send('stt-error', {
                  error: message.error,
                  message: message.message || ''
                });
              }
            } catch (parseError) {
              // Skip invalid JSON
            }
          });
        } catch (outerError) {
          console.error('STDOUT parse error:', outerError);
        }
      });
      
      sttProcess.stderr.on('data', (data) => {
        console.error('🐍 Python stderr:', data.toString());
      });
      
      sttProcess.on('error', (err) => {
        console.error('STT process error:', err);
        dictationActive = false;
        event.sender.send('stt-error', { error: 'process_error', message: err.message });
      });
      
      sttProcess.on('close', (code) => {
        console.log(`🐍 Python process exited with code ${code}`);
        dictationActive = false;
        sttProcess = null;
        event.sender.send('stt-status', { status: 'stopped' });
        
        // If crashed immediately, log why
        if (code !== 0 && chunk_count === 0) {
          console.error('❌ Python STT crashed immediately - check stderr above');
        }
      });
      
      event.sender.send('stt-status', { status: 'listening' });
      console.log('✅ Speech recognition started');
      
      return { success: true };
      
    } catch (error) {
      console.error('❌ Failed to start speech recognition:', error);
      dictationActive = false;
      return { success: false, error: error.message };
    }
  });
  
  // Stop native speech recognition
  ipcMain.handle('stt-stop-native', async () => {
    try {
      if (sttProcess) {
        sttProcess.kill();
        sttProcess = null;
      }
      dictationActive = false;
      console.log('✅ Speech recognition stopped');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  /**
   * Resume Extraction Handler
   * Calls external API from main process (bypasses CSP restrictions)
   */
  ipcMain.handle('extract-resume-buffer', async (event, fileData) => {
    try {
      console.log('📄 Extracting resume:', fileData?.name);
      
      // Validate fileData
      if (!fileData || !fileData.buffer) {
        throw new Error('Invalid file data received');
      }
      
      // Convert base64 buffer back to buffer
      const buffer = Buffer.from(fileData.buffer, 'base64');
      
      // Create temporary file
      const tempDir = app.getPath('temp');
      const tempFilePath = path.join(tempDir, `resume-${Date.now()}-${fileData.name}`);
      fs.writeFileSync(tempFilePath, buffer);
      
      // Create form data
      const form = new FormData();
      form.append('resume', fs.createReadStream(tempFilePath), {
        filename: fileData.name,
        contentType: fileData.type
      });

      const response = await axios.post('https://smarty-ai-ten.vercel.app/api/resumeextract', form, {
        headers: {
          ...form.getHeaders(),
          'Accept': 'application/json'
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 30000
      });

      // Clean up temporary file
      fs.unlinkSync(tempFilePath);

      console.log('✅ Resume extracted successfully');
      return { ok: true, data: response.data };
    } catch (error) {
      console.error('❌ Resume extraction failed:', error.message);
      const errorMsg = error.response?.data?.error || error.message || 'Unknown error';
      return { ok: false, error: errorMsg };
    }
  });

  /**
   * Screenshot OCR Handler
   * Captures screen and extracts text using Tesseract
   */
  ipcMain.handle('capture-screenshot-ocr', async () => {
    return new Promise((resolve) => {
      // Use improved OCR script with better error handling
      const scriptPath = path.join(__dirname, 'scripts', 'screenshot_ocr_alt.py');
      // Use full path for GUI app (no PATH inheritance)
      const pythonProcess = spawn('/usr/bin/python3', [scriptPath]);

      let output = '';
      let errorOutput = '';

      pythonProcess.stdout.on('data', (data) => {
        output += data.toString();
      });

      pythonProcess.stderr.on('data', (data) => {
        errorOutput += data.toString();
        console.log('📝 OCR stderr:', data.toString());
      });

      pythonProcess.on('close', (code) => {
        console.log(`📸 OCR script exited with code ${code}`);
        console.log(`📝 OCR output length: ${output.length} characters`);
        console.log(`📝 OCR raw output: "${output.substring(0, 200)}"`);
        
        if (code !== 0) {
          console.error('❌ OCR failed:', errorOutput);
          
          // Check if it's a tesseract installation issue
          if (errorOutput.includes('tesseract is not installed') || 
              errorOutput.includes('not found') ||
              errorOutput.includes('TesseractNotFoundError')) {
            resolve({ 
              success: false, 
              error: 'Tesseract OCR not installed. Run: brew install tesseract\nOr see: TESSERACT_FIX_NOW.md'
            });
          } else {
            resolve({ success: false, error: errorOutput || 'Python script failed' });
          }
          return;
        }
        
        try {
          const result = JSON.parse(output);
          console.log('✅ OCR result:', JSON.stringify(result).substring(0, 200));
          if (result.text) {
            console.log('✅ OCR extracted text:', result.text.substring(0, 100) + '...');
          } else {
            console.log('⚠️ OCR found no text in screenshot');
          }
          resolve(result);
        } catch (e) {
          console.error('❌ Failed to parse OCR output:', output);
          resolve({ success: false, error: 'Failed to parse OCR output: ' + output });
        }
      });

      // Handle spawn errors
      pythonProcess.on('error', (err) => {
        console.error('❌ Failed to start OCR process:', err);
        resolve({ 
          success: false, 
          error: 'Failed to start OCR. Make sure Python 3 is installed.' 
        });
      });
    });
  });

  /**
   * Transcribe Audio Handler (Whisper)
   * Uses faster-whisper for offline STT
   * Supports both webm (from MediaRecorder) and raw PCM (from ScreenCaptureKit)
   */
  ipcMain.handle('transcribe-audio', (event, audioBuffer, language = 'en') => {
    return new Promise((resolve) => {
      const buffer = Buffer.from(audioBuffer);
      const tempPath = path.join(os.tmpdir(), `recording-${Date.now()}`);
      
      // Detect audio format
      let tempFile;
      
      // Check for webm magic number (^(4A) 1A 45 DF A3)
      const isWebm = buffer.length > 4 && 
                      buffer[0] === 0x1A && 
                      buffer[1] === 0x45 && 
                      buffer[2] === 0xDF && 
                      buffer[3] === 0xA3;
      
      if (isWebm) {
        tempFile = `${tempPath}.webm`;
        console.log('🎵 Transcribing WebM audio with warmed Whisper worker');
      } else {
        tempFile = `${tempPath}.raw`;
        console.log('🎵 Transcribing raw system audio with warmed Whisper worker');
      }
      
      fs.writeFileSync(tempFile, buffer);
      transcribeWithWorker(tempFile, isWebm ? 'webm' : 'raw', language)
        .then((result) => {
          console.log('✅ Whisper transcribed:', result.text?.substring(0, 100));
          resolve(result);
        })
        .catch((error) => {
          console.error('❌ Transcription failed:', error.message);
          resolve({ success: false, error: error.message });
        })
        .finally(() => fs.unlink(tempFile, () => {}));
    });
  });

  /**
   * Get desktop sources for system audio capture
   * Returns available windows/screens
   */
  ipcMain.handle('get-desktop-sources', async (event) => {
    try {
      console.log('🔍 [Main] get-desktop-sources called, attempting desktopCapturer.getSources()');
      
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
}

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

    // Trigger macOS permission popup by attempting to capture screen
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

/**
 * App Lifecycle Events
 */

// Create windows when Electron is ready
app.whenReady().then(async () => {
  // Load Whisper in parallel with startup checks so the first transcription is fast.
  try {
    getWhisperWorker();
  } catch (error) {
    console.error('❌ Could not warm Whisper:', error.message);
  }

  // Test GLM-5 connection on startup
  console.log('\\n========================================');
  console.log('🤖 Testing GLM-5 Connection...');
  console.log('========================================');
  
  const glmConnected = await testConnection();
  
  if (glmConnected) {
    console.log('✅ GLM-5 Connected Successfully!');
  } else {
    console.log('⚠️  GLM-5 connection failed - chat will use fallback responses');
  }
  console.log('========================================\\n');

  // Check Screen Recording permission FIRST (macOS Sonoma+)
  const hasPermission = await ensureScreenRecordingPermission();
  
  if (!hasPermission) {
    console.log('----------------------------------------');
    console.log('ACTION REQUIRED:');
    console.log('1. Grant Screen Recording permission');
    console.log('2. Restart this app');
    console.log('----------------------------------------');
  }
  
  // Setup display event handlers first
  setupDisplayEventHandlers();
  
  // Setup IPC handlers (only once - check if already setup)
  if (!app.ipcHandlersSetup) {
    setupIPCHandlers();
    app.ipcHandlersSetup = true;
  }

  // Create overlay windows for all existing displays
  createOverlaysForAllDisplays();
  registerMeetingShortcuts();

  // macOS: Recreate windows when dock icon is clicked
  app.on('activate', () => {
    if (overlayWindows.size === 0) {
      createOverlaysForAllDisplays();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  void stopActiveSystemAudio('all windows closed');

  // On macOS, keep app running even when all windows are closed
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Clean up before quitting
let quitAfterAudioCleanup = false;
app.on('before-quit', (event) => {
  if (quitAfterAudioCleanup) return;

  event.preventDefault();
  globalShortcut.unregisterAll();
  stopActiveSystemAudio('application quitting').finally(() => {
    if (whisperWorker) whisperWorker.kill();
    quitAfterAudioCleanup = true;
    closeAllOverlayWindows();
    app.quit();
  });
});

// Re-assert always-on-top when app loses focus — ALL platforms
app.on('browser-window-blur', () => {
  overlayWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.setAlwaysOnTop(true, 'screen-saver', 1);
    }
  });
});
