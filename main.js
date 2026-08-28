/**
 * Invisible Overlay - Main Process
 * Production-ready Electron application with one overlay window per display
 * Each screen gets its own independent overlay window with GLM-5 chat integration
 */

const { app, BrowserWindow, screen, ipcMain, systemPreferences, desktopCapturer, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const FormData = require('form-data');
const axios = require('axios');
const { chatWithGLM, testConnection } = require('./chat-service');
const { captureDisplay, captureAllDisplays } = require('./src/services/screenshotService');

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
    resizable: true,         // Allow user to resize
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

  /**
   * macOS: EXTREME always-on-top for full-screen apps
   */
  if (process.platform === 'darwin') {
    // Set always-on-top with highest level
    win.setAlwaysOnTop(true, 'screen-saver');
    
    // Make visible on all workspaces including full-screen apps
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setMinimizable(false);
    win.setFullScreenable(false);
    
    // Force window to top on ready
    win.once('ready-to-show', () => {
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      win.show();
      win.focus(); // Force focus to bring to front
      win.moveTop();
    });
  }

  /**
   * Load the appropriate UI based on user configuration
   * Check for onboarding or load main chat interface
   */
  checkOnboardingStatus().then(onboarded => {
    if (onboarded) {
      // Load main chat UI
      win.loadFile(path.join(__dirname, 'public', 'index-stt-only.html'));
    } else {
      // Load onboarding UI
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
  win.webContents.openDevTools({ mode: 'detach' });

  /**
   * Cleanup when window is closed
   */
  win.on('closed', () => {
    clearInterval(focusInterval);
    overlayWindows.delete(id);
  });

  /**
   * Store the window in our Map
   */
  overlayWindows.set(id, win);
  
  console.log(`Created overlay window for display ${id} at position (${windowX}, ${windowY})`);
  
  return win;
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
  ipcMain.handle('close-all', () => {
    closeAllOverlayWindows();
  });

  /**
   * GLM-5 Chat Handler
   * Sends user message to GLM-5 and returns AI response
   */
  ipcMain.handle('glm-chat', async (event, data) => {
    try {
      const { message, conversationHistory } = data;
      const response = await chatWithGLM(message, conversationHistory);
      return { success: true, response };
    } catch (error) {
      console.error('GLM-5 chat error:', error.message);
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
   * Resume Extraction Handler
   * Calls external API from main process (bypasses CSP restrictions)
   */
  ipcMain.handle('extract-resume-buffer', async (event, fileData) => {
    try {
      console.log('📄 Extracting resume:', fileData.name);
      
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
  
  // Setup IPC handlers
  setupIPCHandlers();
  
  // Create overlay windows for all existing displays
  createOverlaysForAllDisplays();

  // macOS: Recreate windows when dock icon is clicked
  app.on('activate', () => {
    if (overlayWindows.size === 0) {
      createOverlaysForAllDisplays();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  // On macOS, keep app running even when all windows are closed
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Clean up before quitting
app.on('before-quit', () => {
  closeAllOverlayWindows();
});

// Re-assert always-on-top when app loses focus — ALL platforms
app.on('browser-window-blur', () => {
  overlayWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.setAlwaysOnTop(true, 'screen-saver', 1);
    }
  });
});
