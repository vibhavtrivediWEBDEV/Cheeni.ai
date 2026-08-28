/**
 * Speech Recognition Service
 * Wraps Web Speech API for clean integration
 * Separates microphone (user) and system audio (interviewer) sources
 */

class SpeechRecognitionService {
  constructor() {
    this.userRecognition = null;
    this.systemAudioRecognition = null;
    this.isUserListening = false;
    this.isSystemAudioListening = false;
    this.callbacks = {
      onUserPartialTranscript: null,
      onUserFinalTranscript: null,
      onSystemAudioPartialTranscript: null,
      onSystemAudioFinalTranscript: null,
      onError: null,
      onListeningChange: null
    };
    this.userErrorCount = 0;
    this.systemAudioAvailable = false;
  }

  /**
   * Initialize speech recognition
   */
  initialize() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      console.warn('⚠️ Web Speech API not supported');
      return false;
    }

    // Initialize user (microphone) recognition
    this.userRecognition = new SpeechRecognition();
    this.userRecognition.continuous = true;
    this.userRecognition.interimResults = true;
    this.userRecognition.maxAlternatives = 1;
    this.userRecognition.lang = 'en-US';

    this.userRecognition.onresult = (event) => this._handleUserResult(event);
    this.userRecognition.onerror = (event) => this._handleUserError(event);
    this.userRecognition.onend = () => this._handleUserEnd();

    console.log('✅ Speech recognition initialized');
    return true;
  }

  /**
   * Start listening for user (microphone)
   */
  async startMicrophone() {
    if (!this.userRecognition) {
      if (!this.initialize()) {
        throw new Error('Speech recognition not supported');
      }
    }

    try {
      this.isUserListening = true;
      this.userErrorCount = 0;
      await this.userRecognition.start();
      console.log('🎤 Microphone started');
      this._notifyListeningChange('user', true);
      return true;
    } catch (error) {
      console.error('Failed to start microphone:', error);
      this.isUserListening = false;
      throw error;
    }
  }

  /**
   * Stop listening for user
   */
  stopMicrophone() {
    if (this.userRecognition) {
      this.userRecognition.stop();
    }
    this.isUserListening = false;
    console.log('🔇 Microphone stopped');
    this._notifyListeningChange('user', false);
  }

  /**
   * Start system audio capture
   * Note: System audio capture is limited in browsers
   */
  startSystemAudio() {
    console.warn('⚠️ System audio capture not available in Web Speech API');
    this.systemAudioAvailable = false;
    this._notifyListeningChange('interviewer', false);
    return false;
  }

  /**
   * Stop system audio capture
   */
  stopSystemAudio() {
    if (this.systemAudioRecognition) {
      this.systemAudioRecognition.stop();
    }
    this.isSystemAudioListening = false;
    this._notifyListeningChange('interviewer', false);
  }

  /**
   * Handle user speech result
   * @private
   */
  _handleUserResult(event) {
    let interimTranscript = '';
    let finalTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      
      if (event.results[i].isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    // Send partial transcript
    if (interimTranscript) {
      this._notifyUserPartialTranscript(interimTranscript);
    }

    // Send final transcript
    if (finalTranscript) {
      this._notifyUserFinalTranscript(finalTranscript);
    }
  }

  /**
   * Handle user recognition error
   * @private
   */
  _handleUserError(event) {
    console.error('❌ User speech error:', event.error);
    this.userErrorCount++;

    // Don't stop on aborted
    if (event.error === 'aborted') return;

    // Handle specific errors
    if (event.error === 'network') {
      console.warn('⚠️ Network error - may require internet');
      this._notifyError({
        source: 'user',
        error: 'network',
        message: 'Speech recognition network connection unavailable'
      });
      return;
    }

    if (event.error === 'not-allowed') {
      this._notifyError({
        source: 'user',
        error: 'not-allowed',
        message: 'Microphone permission is required'
      });
      this.stopMicrophone();
      return;
    }

    if (event.error === 'no-speech') {
      return; // Continue listening
    }

    this._notifyError({
      source: 'user',
      error: event.error,
      message: `Speech recognition error: ${event.error}`
    });
  }

  /**
   * Handle user recognition end
   * @private
   */
  _handleUserEnd() {
    console.log('User recognition ended');
    
    // Auto-restart if still listening and not too many errors
    if (this.isUserListening && this.userErrorCount < 3) {
      console.log('🔄 Restarting user recognition...');
      try {
        this.userRecognition.start();
      } catch (error) {
        console.error('Failed to restart:', error);
        this.stopMicrophone();
      }
    } else if (this.userErrorCount >= 3) {
      console.warn('⚠️ Too many errors, stopping auto-restart');
      this.stopMicrophone();
      this._notifyError({
        source: 'user',
        error: 'retries-exceeded',
        message: 'Speech recognition stopped due to repeated errors'
      });
    }
  }

  /**
   * Notify callbacks
   * @private
   */
  _notifyUserPartialTranscript(text) {
    if (this.callbacks.onUserPartialTranscript) {
      this.callbacks.onUserPartialTranscript(text);
    }
  }

  _notifyUserFinalTranscript(text) {
    if (this.callbacks.onUserFinalTranscript) {
      this.callbacks.onUserFinalTranscript(text);
    }
  }

  _notifySystemAudioPartialTranscript(text) {
    if (this.callbacks.onSystemAudioPartialTranscript) {
      this.callbacks.onSystemAudioPartialTranscript(text);
    }
  }

  _notifySystemAudioFinalTranscript(text) {
    if (this.callbacks.onSystemAudioFinalTranscript) {
      this.callbacks.onSystemAudioFinalTranscript(text);
    }
  }

  _notifyError(errorInfo) {
    if (this.callbacks.onError) {
      this.callbacks.onError(errorInfo);
    }
  }

  _notifyListeningChange(source, isListening) {
    if (this.callbacks.onListeningChange) {
      this.callbacks.onListeningChange(source, isListening);
    }
  }

  /**
   * Register callbacks
   */
  on(event, callback) {
    const validEvents = [
      'userPartialTranscript',
      'userFinalTranscript',
      'systemAudioPartialTranscript',
      'systemAudioFinalTranscript',
      'error',
      'listeningChange'
    ];

    if (!validEvents.includes(event)) {
      console.warn(`Invalid event: ${event}`);
      return;
    }

    const callbackName = `on${event.charAt(0).toUpperCase() + event.slice(1)}`;
    if (this.callbacks.hasOwnProperty(callbackName)) {
      this.callbacks[callbackName] = callback;
    }
  }

  /**
   * Get current state
   */
  getState() {
    return {
      isUserListening: this.isUserListening,
      isSystemAudioListening: this.isSystemAudioListening,
      systemAudioAvailable: this.systemAudioAvailable,
      userErrorCount: this.userErrorCount
    };
  }

  /**
   * Cleanup
   */
  destroy() {
    this.stopMicrophone();
    this.stopSystemAudio();
    this.userRecognition = null;
    this.systemAudioRecognition = null;
    console.log('🧹 Speech recognition service destroyed');
  }
}

// Export for renderer process (window object)
if (typeof window !== 'undefined') {
  window.SpeechRecognitionService = SpeechRecognitionService;
}
