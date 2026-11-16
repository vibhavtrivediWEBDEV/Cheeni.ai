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
  closeWindow: async () => {
    return await ipcRenderer.invoke('close-window');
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
   * Check whether Electron supports native capture exclusion on this platform.
   */
  isScreenProtectionAvailable: () => process.platform === 'darwin' || process.platform === 'win32',

  /**
   * Get the capture-protection state applied by the main process.
   */
  getPrivacyStatus: async () => {
    return await ipcRenderer.invoke('get-privacy-status');
  },

  /**
   * Get the current display ID for this window
   * Returns null if not available
   */
  getDisplayId: () => currentDisplayId,

  requestCapability: (capability, payload = null) => {
    return ipcRenderer.invoke('capability:request', capability, payload);
  },

  resolveCapability: (operationId, decision) => {
    return ipcRenderer.invoke('capability:resolve', operationId, decision);
  },

  listCapabilityOperations: () => ipcRenderer.invoke('capability:list'),

  revokeCapability: (capability) => ipcRenderer.invoke('capability:revoke', capability),

  onCapabilityPermissionRequired: (callback) => {
    const listener = (event, operation) => callback(operation);
    ipcRenderer.on('capability-permission-required', listener);
    return () => ipcRenderer.removeListener('capability-permission-required', listener);
  },

  recording: {
    start: request => ipcRenderer.invoke('recording:start', request),
    pause: () => ipcRenderer.invoke('recording:pause'),
    resume: () => ipcRenderer.invoke('recording:resume'),
    stop: () => ipcRenderer.invoke('recording:stop'),
    getStatus: () => ipcRenderer.invoke('recording:status'),
    recover: sessionId => ipcRenderer.invoke('recording:recover', sessionId),
    sendAudioChunk: (source, audioBuffer, metadata) => {
      ipcRenderer.send('recording:audio-chunk', source, audioBuffer, metadata);
    },
    sendVideoSegment: (videoBuffer, metadata) => {
      return ipcRenderer.invoke('recording:video-segment', videoBuffer, metadata);
    },
    onEvent: callback => {
      const listener = (event, recordingEvent) => callback(recordingEvent);
      ipcRenderer.on('recording:event', listener);
      return () => ipcRenderer.removeListener('recording:event', listener);
    }
  },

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
   * @param {string} language - Selected language (en, hi, hinglish, pt, es, zh, auto)
   * @param {AbortSignal} [abortSignal] - Optional abort signal for cancellation
   * @returns {Promise<Object>} - Object with success status and response/error
   */
  glmChat: async (message, conversationHistory = [], language = 'en', abortSignal, action = 'chat') => {
    const abortHandler = abortSignal ? {
      aborted: abortSignal.aborted,
      onabort: abortSignal.onabort
    } : null;
    return await ipcRenderer.invoke('glm-chat', { message, conversationHistory, language, action, abortSignal: abortHandler });
  },

  glmChatStream: (message, conversationHistory = [], language = 'en', onChunk, abortController, action = 'chat') => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const abortSignal = abortController?.signal;
    const abortRequest = () => ipcRenderer.send('glm-chat-stream-abort', requestId);
    if (abortSignal?.aborted) return Promise.resolve({ success: false, error: 'Request aborted' });
    abortSignal?.addEventListener('abort', abortRequest, { once: true });

    return new Promise((resolve, reject) => {
      const listener = (event, payload) => {
        if (payload?.requestId !== requestId) return;
        if (payload.type === 'chunk') {
          if (!abortSignal?.aborted && typeof onChunk === 'function') {
            onChunk(payload.chunk);
          }
          return;
        }
        ipcRenderer.removeListener('glm-chat-stream-event', listener);
        abortSignal?.removeEventListener('abort', abortRequest);
        if (payload.type === 'done') resolve({ success: true, response: payload.response });
        else if (payload.type === 'aborted') resolve({ success: false, error: 'Request aborted' });
        else reject(new Error(payload.error || 'Chat stream failed'));
      };
      ipcRenderer.on('glm-chat-stream-event', listener);
      ipcRenderer.send('glm-chat-stream', requestId, { message, conversationHistory, language, action });
    });
  },

  getApprovedLibraryAnswer: async (question) => {
    return await ipcRenderer.invoke('library:match-answer', question);
  },

  getBackendConfig: async () => {
    return await ipcRenderer.invoke('backend:get-config');
  },

  authenticateBackend: async (data) => {
    return await ipcRenderer.invoke('backend:auth', data);
  },

  saveBackendConfig: async (url, apiKey) => {
    return await ipcRenderer.invoke('backend:save-config', { url, apiKey });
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

  loadConversation: async () => {
    return await ipcRenderer.invoke('conversation:load');
  },

  saveConversation: async (messages) => {
    return await ipcRenderer.invoke('conversation:save', messages);
  },

  clearConversation: async () => {
    return await ipcRenderer.invoke('conversation:clear');
  },

  // Mark onboarding as complete
  completeOnboarding: async () => {
    return await ipcRenderer.invoke('complete-onboarding');
  },

  /**
   * Permission Management - PRODUCTION
   */
  
  // Get all permissions status
  getPermissions: async () => {
    return await ipcRenderer.invoke('check-all-permissions');
  },

  // Request microphone permission
  requestMicrophonePermission: async () => {
    return await ipcRenderer.invoke('request-microphone-permission');
  },

  // Check screen recording permission
  checkScreenPermission: async () => {
    return await ipcRenderer.invoke('check-screen-permission');
  },

  // Check system audio capability
  checkSystemAudio: async () => {
    return await ipcRenderer.invoke('system-audio:is-available');
  },

  // Start system audio capture and return renderer capture details when required
  startSystemAudio: async () => {
    return await ipcRenderer.invoke('system-audio:start', []);
  },

  // Stop system audio capture
  stopSystemAudio: async () => {
    return await ipcRenderer.invoke('system-audio:stop');
  },

  // Open System Settings (macOS)
  openSystemSettings: () => {
    ipcRenderer.send('open-system-settings');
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
   * Auto-resize window based on content
   * @param {number} width - Desired width (will be constrained to min/max)
   * @param {number} height - Desired height (will be constrained to min/max)
   * @returns {Promise<Object>} - Object with success status and new dimensions
   */
  autoResize: async (width, height) => {
    return await ipcRenderer.invoke('auto-resize', { width, height });
  },

  setWindowMode: async (mode, layout = 'horizontal') => {
    return await ipcRenderer.invoke('set-window-mode', { mode, layout });
  },

  setWindowSide: async (side) => {
    return await ipcRenderer.invoke('set-window-side', side);
  },

  setWindowOpacity: async (opacity) => {
    return await ipcRenderer.invoke('set-window-opacity', opacity);
  },

  readClipboardText: async () => {
    return await ipcRenderer.invoke('clipboard:read-text');
  },

  onShortcutAction: (callback) => {
    const listener = (event, action, payload) => callback(action, payload);
    ipcRenderer.on('shortcut-action', listener);
    return () => ipcRenderer.removeListener('shortcut-action', listener);
  },

  /**
   * Resume Extraction
    * Runs only after the user selects a resume file.
   */
  extractResumeBuffer: async (fileData) => {
    return await ipcRenderer.invoke('extract-resume-buffer', fileData);
  },
  
  /** Resume upload */
  uploadResume: async (uint8Array, filename) => {
    return await ipcRenderer.invoke('upload-resume', uint8Array, filename);
  },

  // Listen for system audio buffers (from main process)
  onSystemAudioBuffer: (callback) => {
    ipcRenderer.on('system-audio-buffer', (event, audioBuffer) => callback(audioBuffer));
  },
  
  // Screenshot OCR
  captureScreenshotOCR: async () => {
    return await ipcRenderer.invoke('capture-screenshot-ocr');
  },

  checkWindowsOcrReadiness: async () => {
    return await ipcRenderer.invoke('check-windows-ocr-readiness');
  },

  openWindowsSettings: (page) => {
    ipcRenderer.send('open-windows-settings', page);
  },
  
  // Whisper transcription
  transcribeAudio: (audioBuffer, language = 'en') => ipcRenderer.invoke('transcribe-audio', audioBuffer, language),
  
  /**
   * Platform system-audio capture
   */
  systemAudio: {
    /**
     * Check if a system-audio provider is available
     */
    isAvailable: async () => {
      return await ipcRenderer.invoke('system-audio:is-available');
    },
    
    /**
     * Start system audio capture
     * @param {Array<string>} processNames - Optional: specific processes to capture
     */
    start: async (processNames = []) => {
      return await ipcRenderer.invoke('system-audio:start', processNames);
    },
    
    /**
     * Stop system audio capture
     */
    stop: async () => {
      return await ipcRenderer.invoke('system-audio:stop');
    },
    
    /**
     * Listen for audio buffers
     */
    onAudioBuffer: (callback) => {
      ipcRenderer.on('system-audio-buffer', (event, audioBuffer) => {
        callback(audioBuffer);
      });
    },
    
    /**
     * Remove audio buffer listener
     */
    removeAudioBufferListener: () => {
      ipcRenderer.removeAllListeners('system-audio-buffer');
    }
  },
  
  /**
   * Legacy: Get available audio/video sources
   * @deprecated Use systemAudio instead
   */
  getSystemAudioSources: async () => {
    return await ipcRenderer.invoke('get-desktop-sources');
  },
  
  /**
   * Check Screen Recording permission
   */
  checkScreenPermission: async () => {
    return await ipcRenderer.invoke('check-screen-permission');
  },
  
  /**
   * Open System Preferences > Screen Recording
   */
  openScreenPermissionSettings: async () => {
    return await ipcRenderer.invoke('open-screen-permission-settings');
  }
});
