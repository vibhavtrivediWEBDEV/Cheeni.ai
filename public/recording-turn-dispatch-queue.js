(function exposeRecordingTurnDispatchQueue(root, factory) {
    const RecordingTurnDispatchQueue = factory();
    if (typeof module === 'object' && module.exports) module.exports = { RecordingTurnDispatchQueue };
    else root.RecordingTurnDispatchQueue = RecordingTurnDispatchQueue;
})(typeof globalThis === 'object' ? globalThis : this, function createRecordingTurnDispatchQueue() {
    return class RecordingTurnDispatchQueue {
        constructor({ worker, canRun = () => true, maxRememberedTurns = 1000 }) {
            this.worker = worker;
            this.canRun = canRun;
            this.maxRememberedTurns = maxRememberedTurns;
            this.pending = [];
            this.pendingTurnIds = new Set();
            this.acceptedTurnIds = new Set();
            this.acceptedTurnOrder = [];
            this.running = false;
            this.idleResolvers = [];
        }

        get pendingCount() {
            return this.pending.length;
        }

        enqueue(turn) {
            const turnId = String(turn?.questionId || turn?.turnId || '').trim();
            if (!turnId || this.pendingTurnIds.has(turnId) || this.acceptedTurnIds.has(turnId)) return false;
            turn.dispatchId = turnId;
            this.pendingTurnIds.add(turnId);
            this.pending.push(turn);
            void this.drain();
            return true;
        }

        async drain() {
            if (this.running || !this.canRun()) return;
            this.running = true;
            try {
                while (this.pending.length && this.canRun()) {
                    const turn = this.pending[0];
                    let accepted = false;
                    const result = await this.worker(turn, () => { accepted = true; });
                    if (!accepted && result !== true) break;
                    this.pending.shift();
                    this.pendingTurnIds.delete(turn.dispatchId);
                    this.rememberAccepted(turn.dispatchId);
                }
            } finally {
                this.running = false;
                if (!this.pending.length) {
                    this.idleResolvers.splice(0).forEach(resolve => resolve());
                }
            }
        }

        idle() {
            if (!this.running && !this.pending.length) return Promise.resolve();
            return new Promise(resolve => this.idleResolvers.push(resolve));
        }

        rememberAccepted(turnId) {
            this.acceptedTurnIds.add(turnId);
            this.acceptedTurnOrder.push(turnId);
            while (this.acceptedTurnOrder.length > this.maxRememberedTurns) {
                this.acceptedTurnIds.delete(this.acceptedTurnOrder.shift());
            }
        }
    };
});