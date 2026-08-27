/**
 * Invisible Overlay - Main Process
 * Production-ready Electron application with one overlay window per display
 * Each screen gets its own independent overlay window
 */

const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');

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
   */
  const windowWidth = 420;
  const windowHeight = 300;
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
    webPreferences: {
      nodeIntegration: false,        // Security: Disable Node.js integration
      contextIsolation: true,        // Security: Isolate JS contexts
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: [`displayId=${id}`] // Pass display ID to renderer
    }
  });

  /**
   * Screen Share Protection (Windows only)
   */
  win.setContentProtection(true);

  /**
   * Set the strongest always-on-top level
   */
  win.setAlwaysOnTop(true, 'screen-saver');

  /**
   * macOS: Make window visible on all workspaces and full-screen apps
   */
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  /**
   * Load the overlay UI
   */
  win.loadFile(path.join(__dirname, 'public', 'index.html'));

  /**
   * macOS-specific: Instant re-assertion on blur events
   * This ensures the overlay snaps back on top within a frame when focus changes
   * More reliable than pure polling, which can have up to 1s delay
   */
  if (process.platform === 'darwin') {
    // Instantly re-assert always-on-top the moment this window loses focus
    win.on('blur', () => {
      if (win.isDestroyed()) return;
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.showInactive(); // Brings to front WITHOUT stealing focus (avoids focus-fight flicker)
    });
  }

  /**
   * Periodic focus mechanism to keep window on top (fallback)
   * This ensures the window stays above browser windows and other apps
   */
  const focusInterval = setInterval(() => {
    if (win.isDestroyed()) {
      clearInterval(focusInterval);
      return;
    }
    
    // Re-apply always-on-top to force it to the top
    win.setAlwaysOnTop(true, 'screen-saver');
    
    // Use showInactive() instead of focus() to avoid focus tug-of-war
    // Raises z-order without stealing keyboard/mouse focus
    win.showInactive();
  }, 1000); // Check every 1 second

  /**
   * Development mode: Uncomment to open DevTools for debugging
   */
  // win.webContents.openDevTools({ mode: 'detach' });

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
}

/**
 * App Lifecycle Events
 */

// Create windows when Electron is ready
app.whenReady().then(() => {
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

// macOS-specific: Re-assert always-on-top when app loses focus (e.g. switching to Chrome)
if (process.platform === 'darwin') {
  app.on('browser-window-blur', () => {
    overlayWindows.forEach((win) => {
      if (!win.isDestroyed()) {
        win.setAlwaysOnTop(true, 'screen-saver', 1);
      }
    });
  });
}
