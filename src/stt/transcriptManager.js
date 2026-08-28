/**
 * Transcript Manager
 * Manages transcripts from multiple sources (user, interviewer)
 * Provides normalized transcript interface
 */

class TranscriptManager {
  constructor() {
    this.transcripts = [];
    this.userPartialTranscript = '';
    this.userFinalTranscript = '';
    this.interviewerPartialTranscript = '';
    this.interviewerFinalTranscript = '';
    this.callbacks = {
      onTranscript: null,
      onPartialTranscript: null
    };
  }

  /**
   * Add transcript entry
   * @param {Object} entry - Transcript entry
   */
  addTranscript(entry) {
    const normalizedEntry = {
      id: Date.now(),
      source: entry.source || 'user', // 'user' or 'interviewer'
      inputType: entry.inputType || 'speech', // 'speech' or 'text'
      text: entry.text || '',
      timestamp: entry.timestamp || Date.now(),
      isFinal: entry.isFinal !== false
    };

    this.transcripts.push(normalizedEntry);

    // Update source-specific transcripts
    if (normalizedEntry.source === 'user') {
      if (normalizedEntry.isFinal) {
        this.userFinalTranscript = normalizedEntry.text;
      } else {
        this.userPartialTranscript = normalizedEntry.text;
      }
    } else if (normalizedEntry.source === 'interviewer') {
      if (normalizedEntry.isFinal) {
        this.interviewerFinalTranscript = normalizedEntry.text;
      } else {
        this.interviewerPartialTranscript = normalizedEntry.text;
      }
    }

    // Notify callbacks
    if (normalizedEntry.isFinal && this.callbacks.onTranscript) {
      this.callbacks.onTranscript(normalizedEntry);
    } else if (!normalizedEntry.isFinal && this.callbacks.onPartialTranscript) {
      this.callbacks.onPartialTranscript(normalizedEntry);
    }

    return normalizedEntry;
  }

  /**
   * Clear all transcripts
   */
  clearTranscripts() {
    this.transcripts = [];
    this.userPartialTranscript = '';
    this.userFinalTranscript = '';
    this.interviewerPartialTranscript = '';
    this.interviewerFinalTranscript = '';
    console.log('🧹 All transcripts cleared');
  }

  /**
   * Get all transcripts
   */
  getAllTranscripts() {
    return [...this.transcripts];
  }

  /**
   * Get user transcripts
   */
  getUserTranscripts() {
    return this.transcripts.filter(t => t.source === 'user');
  }

  /**
   * Get interviewer transcripts
   */
  getInterviewerTranscripts() {
    return this.transcripts.filter(t => t.source === 'interviewer');
  }

  /**
   * Register callbacks
   */
  on(event, callback) {
    if (event === 'transcript') {
      this.callbacks.onTranscript = callback;
    } else if (event === 'partialTranscript') {
      this.callbacks.onPartialTranscript = callback;
    }
  }

  /**
   * Get current state
   */
  getState() {
    return {
      transcripts: this.transcripts,
      userPartialTranscript: this.userPartialTranscript,
      userFinalTranscript: this.userFinalTranscript,
      interviewerPartialTranscript: this.interviewerPartialTranscript,
      interviewerFinalTranscript: this.interviewerFinalTranscript,
      totalTranscripts: this.transcripts.length
    };
  }
}

// Export for renderer process (window object)
if (typeof window !== 'undefined') {
  window.TranscriptManager = TranscriptManager;
}
