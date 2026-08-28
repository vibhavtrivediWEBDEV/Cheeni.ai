/**
 * STT Service Abstraction Layer
 * Provides modular speech-to-text with pluggable providers
 */

class STTService {
  constructor() {
    this.provider = null;
    this.isListening = false;
    this.isPaused = false;
    this.callbacks = {
      onPartialTranscript: null,
      onFinalTranscript: null,
      onError: null,
      onListeningState: null
    };
  }

  /**
   * Initialize STT provider
   * @param {Object} provider - STT provider instance
   */
  setProvider(provider) {
    this.provider = provider;
  }

  /**
   * Start listening for audio
   */
  async start() {
    if (!this.provider) {
      throw new Error('No STT provider configured');
    }
    
    try {
      this.isListening = true;
      this.isPaused = false;
      await this.provider.start();
      this._notifyListeningState(true);
    } catch (error) {
      this.isListening = false;
      throw error;
    }
  }

  /**
   * Stop listening
   */
  async stop() {
    if (!this.provider) return;
    
    try {
      await this.provider.stop();
      this.isListening = false;
      this._notifyListeningState(false);
    } catch (error) {
      console.error('STT stop error:', error);
      throw error;
    }
  }

  /**
   * Pause transcription (keep microphone open)
   */
  pause() {
    if (!this.provider || !this.isListening) return;
    
    this.isPaused = true;
    if (this.provider.pause) {
      this.provider.pause();
    }
  }

  /**
   * Resume transcription
   */
  resume() {
    if (!this.provider || !this.isListening) return;
    
    this.isPaused = false;
    if (this.provider.resume) {
      this.provider.resume();
    }
  }

  /**
   * Register callbacks
   * @param {string} event - Event name (onPartialTranscript, onFinalTranscript, onError)
   * @param {Function} callback - Callback function
   */
  on(event, callback) {
    if (this.callbacks.hasOwnProperty(event)) {
      this.callbacks[event] = callback;
    }
  }

  /**
   * Notify partial transcript
   * @private
   */
  _notifyPartialTranscript(transcript) {
    if (this.callbacks.onPartialTranscript) {
      this.callbacks.onPartialTranscript(transcript);
    }
  }

  /**
   * Notify final transcript
   * @private
   */
  _notifyFinalTranscript(transcript) {
    if (this.callbacks.onFinalTranscript) {
      this.callbacks.onFinalTranscript(transcript);
    }
  }

  /**
   * Notify error
   * @private
   */
  _notifyError(error) {
    if (this.callbacks.onError) {
      this.callbacks.onError(error);
    }
  }

  /**
   * Notify listening state change
   * @private
   */
  _notifyListeningState(isListening) {
    if (this.callbacks.onListeningState) {
      this.callbacks.onListeningState(isListening);
    }
  }
}

module.exports = STTService;
