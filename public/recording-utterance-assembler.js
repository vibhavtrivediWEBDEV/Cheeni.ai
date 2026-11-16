(function exposeRecordingUtteranceAssembler(root, factory) {
    const RecordingUtteranceAssembler = factory();
    if (typeof module === 'object' && module.exports) module.exports = { RecordingUtteranceAssembler };
    else root.RecordingUtteranceAssembler = RecordingUtteranceAssembler;
})(typeof globalThis === 'object' ? globalThis : this, function createRecordingUtteranceAssembler() {
    function mergeTranscriptText(existingText, nextText) {
        const existingWords = String(existingText || '').trim().split(/\s+/).filter(Boolean);
        const nextWords = String(nextText || '').trim().split(/\s+/).filter(Boolean);
        const normalize = word => word.toLowerCase().replace(/[^a-z0-9']/g, '');
        const overlapLimit = Math.min(existingWords.length, nextWords.length, 12);
        let overlap = 0;
        for (let count = overlapLimit; count > 0; count -= 1) {
            const suffix = existingWords.slice(-count).map(normalize).join(' ');
            const prefix = nextWords.slice(0, count).map(normalize).join(' ');
            if (suffix === prefix) {
                overlap = count;
                break;
            }
        }
        return [...existingWords, ...nextWords.slice(overlap)].join(' ');
    }

    function isShortFragment(text) {
        const words = text.trim().split(/\s+/);
        return words.length < 3 && !/\?$/.test(text) && !/^(?:explain|describe|define|compare|solve|implement|write|summarize|discuss|elaborate|list|show|calculate)\b/i.test(text);
    }

    return class RecordingUtteranceAssembler {
        constructor({ onComplete, fallbackMs = 1000, explicitQuestionMs = 350, interviewerSilenceMs = 500, candidateDebounceMs = 100 }) {
            this.onComplete = onComplete;
            this.fallbackMs = fallbackMs;
            this.explicitQuestionMs = explicitQuestionMs;
            this.interviewerSilenceMs = interviewerSilenceMs;
            this.candidateDebounceMs = candidateDebounceMs;
            this.pending = null;
            this.timer = null;
            this.candidateTimer = null;
            this.pendingFinalTurnIds = new Set();
            this.interviewerTurnOpen = false;
            this.interviewerSilenceSince = null;
            this.candidateFlushRequested = false;
            this.questionSequence = 0;
        }

        push(fragment) {
            const text = String(fragment?.text || '').trim();
            if (!text) return false;
            if (this.pending && fragment.sessionId !== this.pending.sessionId) this.flush();
            if (!this.pending) {
                this.pending = { ...fragment, text, turnIds: [fragment.turnId].filter(Boolean) };
            } else {
                this.pending.text = mergeTranscriptText(this.pending.text, text);
                this.pending.endedAt = fragment.endedAt;
                this.pending.speechEndedAt = fragment.speechEndedAt;
                this.pending.turnFinalizedAt = fragment.turnFinalizedAt;
                this.pending.transcriptionCompletedAt = fragment.transcriptionCompletedAt;
                if (fragment.turnId && !this.pending.turnIds.includes(fragment.turnId)) this.pending.turnIds.push(fragment.turnId);
                this.pending.turnId = this.pending.turnIds.join('+');
            }
            if (Number.isFinite(fragment.speechEndedAt)) this.interviewerSilenceSince = fragment.speechEndedAt;
            else if (Number.isFinite(fragment.endedAt) && this.interviewerSilenceSince === null) this.interviewerSilenceSince = fragment.endedAt;
            this.scheduleFallback();
            return true;
        }

        markTranscriptionPending(turnId) {
            if (!turnId) return;
            this.pendingFinalTurnIds.add(String(turnId));
            clearTimeout(this.timer);
            this.timer = null;
        }

        completeTranscription(turnId) {
            if (turnId) this.pendingFinalTurnIds.delete(String(turnId));
            this.dispatchIfReady();
        }

        setInterviewerState(state, timestamp = Date.now()) {
            const eventTime = Number.isFinite(timestamp) ? timestamp : Date.now();
            if (state === 'SPEAKING') {
                this.interviewerTurnOpen = true;
                this.interviewerSilenceSince = null;
                this.candidateFlushRequested = false;
                clearTimeout(this.timer);
                this.timer = null;
                clearTimeout(this.candidateTimer);
                this.candidateTimer = null;
                return;
            }
            if (state === 'POSSIBLE_END') {
                this.interviewerSilenceSince = eventTime;
                return;
            }
            if (state === 'FINALIZING') {
                this.interviewerTurnOpen = true;
                if (this.interviewerSilenceSince === null) this.interviewerSilenceSince = eventTime;
                return;
            }
            if (state === 'IDLE') {
                this.interviewerTurnOpen = false;
                if (this.interviewerSilenceSince === null) this.interviewerSilenceSince = eventTime;
                this.dispatchIfReady();
            }
        }

        onCandidateSpeechStart(timestamp = Date.now()) {
            if (!this.pending && this.pendingFinalTurnIds.size === 0 && !this.interviewerTurnOpen) return false;
            clearTimeout(this.candidateTimer);
            const eventTime = Number.isFinite(timestamp) ? timestamp : Date.now();
            const silentForMs = this.interviewerSilenceSince === null
                ? 0
                : Math.max(0, eventTime - this.interviewerSilenceSince);
            const guardWaitMs = Math.max(0, this.interviewerSilenceMs - silentForMs);
            this.candidateTimer = setTimeout(() => {
                this.candidateTimer = null;
                const now = Date.now();
                const currentSilenceMs = this.interviewerSilenceSince === null
                    ? 0
                    : Math.max(0, now - this.interviewerSilenceSince);
                if (currentSilenceMs < this.interviewerSilenceMs) return;
                this.candidateFlushRequested = true;
                this.dispatchIfReady();
            }, Math.max(this.candidateDebounceMs, guardWaitMs));
            return true;
        }

        scheduleFallback() {
            clearTimeout(this.timer);
            this.timer = null;
            if (!this.pending || this.interviewerTurnOpen || this.pendingFinalTurnIds.size) return;
            const completeQuestion = /\?$/.test(this.pending.text) && this.pending.text.trim().split(/\s+/).length >= 3;
            const waitMs = completeQuestion ? this.explicitQuestionMs : isShortFragment(this.pending.text) ? 2500 : this.fallbackMs;
            this.timer = setTimeout(() => this.flush(), waitMs);
        }

        dispatchIfReady() {
            if (this.candidateFlushRequested && !this.interviewerTurnOpen && this.pendingFinalTurnIds.size === 0) {
                this.flush();
            } else {
                this.scheduleFallback();
            }
        }

        flush() {
            clearTimeout(this.timer);
            clearTimeout(this.candidateTimer);
            this.timer = null;
            this.candidateTimer = null;
            if (!this.pending) return null;
            const utterance = this.pending;
            this.pending = null;
            this.candidateFlushRequested = false;
            if (isShortFragment(utterance.text)) return null;
            utterance.assembledAt = Date.now();
            utterance.questionId = `${utterance.sessionId || 'recording'}:${utterance.turnIds.join('+') || ++this.questionSequence}`;
            utterance.speechToDispatchMs = Number.isFinite(utterance.speechEndedAt)
                ? Math.max(0, utterance.assembledAt - utterance.speechEndedAt)
                : null;
            this.onComplete(utterance);
            return utterance;
        }
    };
});