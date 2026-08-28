/**
 * Preload Script - Secure Bridge between Main and Renderer Processes
 * Exposes safe APIs to the renderer process via contextBridge
 */

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Get the display ID from command line arguments
 * The main process passes the display ID via additionalArguments
 */
function getDisplayIdFromArgs() {
  const args = process.argv;
  const displayIdArg = args.find(arg => arg.startsWith('displayId='));
  if (displayIdArg) {
    return parseInt(displayIdArg.split('=')[1]);
  }
  return null;
}

const currentDisplayId = getDisplayIdFromArgs();

/**
 * Expose a secure API to the renderer process
 * Using contextBridge ensures the renderer can't directly access Node.js
 * This follows Electron security best practices
 */
contextBridge.exposeInMainWorld('overlayAPI', {
  
  /**
   * Close the overlay window
   * Used by the close button in the UI
   */
  closeWindow: () => {
    window.close();
  },

  /**
   * Ping function for testing communication
   * Can be used to verify the preload script is working
   */
  ping: () => 'pong',

  /**
   * Get the current platform
   * Useful for platform-specific features in the UI
   */
  getPlatform: () => process.platform,

  /**
   * Check if screen protection is available
   * Returns true on Windows, false on other platforms
   */
  isScreenProtectionAvailable: () => process.platform === 'win32',

  /**
   * Get the current display ID for this window
   * Returns null if not available
   */
  getDisplayId: () => currentDisplayId,

  /**
   * Get all connected displays information
   * @returns {Promise<Array>} - Array of display objects
   */
  getDisplays: async () => {
    return await ipcRenderer.invoke('get-displays');
  },

  /**
   * Close all overlay windows
   */
  closeAll: async () => {
    return await ipcRenderer.invoke('close-all');
  },

  /**
   * Send message to GLM-5 and get AI response
   * @param {string} message - User's message
   * @param {Array} conversationHistory - Previous messages for context
   * @returns {Promise<Object>} - Object with success status and response/error
   */
  glmChat: async (message, conversationHistory = []) => {
    return await ipcRenderer.invoke('glm-chat', { message, conversationHistory });
  },

  /**
   * Capture screenshot of current display
   * @param {number} displayId - Optional display ID (uses current window's display if not provided)
   * @returns {Promise<Object>} - Object with success status and imageData/error
   */
  captureScreenshot: async (displayId = null) => {
    return await ipcRenderer.invoke('capture-screenshot', displayId);
  },

  /**
   * Profile & Onboarding Management
   */
  
  // Check if user has completed onboarding
  checkOnboarding: async () => {
    return await ipcRenderer.invoke('check-onboarding');
  },

  // Save user profile data (from resume)
  saveProfile: async (profileData) => {
    return await ipcRenderer.invoke('save-profile', profileData);
  },

  // Load user profile data
  loadProfile: async () => {
    return await ipcRenderer.invoke('load-profile');
  },

  // Save job description
  saveJD: async (jdText) => {
    return await ipcRenderer.invoke('save-jd', jdText);
  },

  // Load job description
  loadJD: async () => {
    return await ipcRenderer.invoke('load-jd');
  },

  // Mark onboarding as complete
  completeOnboarding: async () => {
    return await ipcRenderer.invoke('complete-onboarding');
  },

  /**
   * Profile Management
   */
  getStoredProfile: async () => {
    return await ipcRenderer.invoke('get-stored-profile');
  },

  clearProfile: async () => {
    return await ipcRenderer.invoke('clear-profile');
  },

  /**
   * Navigation API
   */
  loadChatUI: () => {
    window.location.href = 'index-stt-only.html';
  },

  /**
   * Resume Extraction
   * Calls external API from main process (bypasses CSP)
   */
  extractResumeBuffer: async (fileData) => {
    return await ipcRenderer.invoke('extract-resume-buffer', fileData);
  }
});
