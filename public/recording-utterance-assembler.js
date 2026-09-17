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

    return class RecordingUtteranceAssembler {
        constructor({ onComplete, settleMs = 350, maxGapMs = 2400 }) {
            this.onComplete = onComplete;
            this.settleMs = settleMs;
            this.maxGapMs = maxGapMs;
            this.pending = null;
            this.timer = null;
            this.speaking = false;
        }

        push(fragment) {
            const text = String(fragment?.text || '').trim();
            if (!text) return false;
            const gapMs = this.pending && Number.isFinite(fragment.startedAt) && Number.isFinite(this.pending.endedAt)
                ? fragment.startedAt - this.pending.endedAt
                : 0;
            if (this.pending && (fragment.sessionId !== this.pending.sessionId || gapMs > this.maxGapMs)) this.flush();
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
            this.schedule();
            return true;
        }

        setSpeaking(speaking) {
            this.speaking = Boolean(speaking);
            if (this.speaking) clearTimeout(this.timer);
            else this.schedule();
        }

        schedule() {
            clearTimeout(this.timer);
            this.timer = null;
            if (!this.pending || this.speaking) return;
            this.timer = setTimeout(() => this.flush(), this.settleMs);
        }

        flush() {
            clearTimeout(this.timer);
            this.timer = null;
            if (!this.pending) return null;
            const utterance = this.pending;
            this.pending = null;
            utterance.assembledAt = Date.now();
            utterance.speechToDispatchMs = Number.isFinite(utterance.speechEndedAt)
                ? Math.max(0, utterance.assembledAt - utterance.speechEndedAt)
                : null;
            this.onComplete(utterance);
            return utterance;
        }
    };
});