/**
 * Web Speech API Provider for STT
 * Uses browser's built-in speech recognition (Chrome/Edge)
 * Note: This runs in renderer process
 */

class WebSpeechProvider {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.callbacks = {
      onPartialTranscript: null,
      onFinalTranscript: null,
      onError: null
    };
    
    this._initRecognition();
  }

  /**
   * Initialize Speech Recognition
   * @private
   */
  _initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      console.warn('⚠️ Web Speech API not supported in this browser');
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;         // Keep listening
    this.recognition.interimResults = true;     // Get partial results
    this.recognition.maxAlternatives = 1;
    this.recognition.lang = 'en-US';

    // Handle results
    this.recognition.onresult = (event) => {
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
        this._notifyPartialTranscript(interimTranscript);
      }

      // Send final transcript
      if (finalTranscript) {
        this._notifyFinalTranscript(finalTranscript);
      }
    };

    // Handle errors
    this.recognition.onerror = (event) => {
      console.error('❌ Speech recognition error:', event.error);
      
      // Don't stop on aborted errors (user stopped)
      if (event.error !== 'aborted') {
        this._notifyError(new Error(`Speech recognition error: ${event.error}`));
      }
    };

    // Auto-restart on end (if still listening)
    this.recognition.onend = () => {
      if (this.isListening) {
        console.log('🔄 Restarting speech recognition...');
        try {
          this.recognition.start();
        } catch (error) {
          console.error('Failed to restart recognition:', error);
        }
      }
    };
  }

  /**
   * Start listening
   */
  async start() {
    if (!this.recognition) {
      throw new Error('Web Speech API not supported');
    }

    try {
      this.isListening = true;
      await this.recognition.start();
      console.log('🎤 Web Speech API started');
    } catch (error) {
      this.isListening = false;
      throw error;
    }
  }

  /**
   * Stop listening
   */
  async stop() {
    if (!this.recognition) return;

    this.isListening = false;
    this.recognition.stop();
    console.log('🔇 Web Speech API stopped');
  }

  /**
   * Set language
   * @param {string} lang - Language code (e.g., 'en-US', 'hi-IN')
   */
  setLanguage(lang) {
    if (this.recognition) {
      this.recognition.lang = lang;
    }
  }

  /**
   * Register callbacks
   */
  onPartialTranscript(callback) {
    this.callbacks.onPartialTranscript = callback;
  }

  onFinalTranscript(callback) {
    this.callbacks.onFinalTranscript = callback;
  }

  onError(callback) {
    this.callbacks.onError = callback;
  }

  _notifyPartialTranscript(transcript) {
    if (this.callbacks.onPartialTranscript) {
      this.callbacks.onPartialTranscript(transcript);
    }
  }

  _notifyFinalTranscript(transcript) {
    if (this.callbacks.onFinalTranscript) {
      this.callbacks.onFinalTranscript(transcript);
    }
  }

  _notifyError(error) {
    if (this.callbacks.onError) {
      this.callbacks.onError(error);
    }
  }
}

// Export for renderer process (window object)
if (typeof window !== 'undefined') {
  window.WebSpeechProvider = WebSpeechProvider;
}
