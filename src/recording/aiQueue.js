const { EventEmitter } = require('events');

class AIQueue extends EventEmitter {
  constructor(options = {}) {
    super();
    this.worker = options.worker;
    this.concurrency = options.concurrency || 1;
    this.cancelStale = options.cancelStale !== false;
    this.pending = [];
    this.active = new Map();
    this.knownIds = new Set();
    this.closed = false;
  }

  enqueue(task) {
    if (this.closed || !task?.id || this.knownIds.has(task.id)) return false;
    this.knownIds.add(task.id);
    this.pending.unshift(task);
    if (this.cancelStale) {
      for (const active of this.active.values()) active.controller.abort();
      this.pending = [task];
    }
    this.drain();
    return true;
  }

  close() {
    this.closed = true;
    this.pending = [];
    for (const active of this.active.values()) active.controller.abort();
  }

  async idle() {
    if (this.pending.length === 0 && this.active.size === 0) return;
    await new Promise(resolve => this.once('idle', resolve));
  }

  drain() {
    while (!this.closed && this.active.size < this.concurrency && this.pending.length) {
      const task = this.pending.shift();
      const controller = new AbortController();
      this.active.set(task.id, { task, controller });
      Promise.resolve(this.worker(task, controller.signal))
        .then(result => {
          if (!controller.signal.aborted) this.emit('complete', { task, result });
          else this.emit('stale', { task });
        })
        .catch(error => {
          if (controller.signal.aborted) this.emit('stale', { task });
          else this.emit('error', { task, error });
        })
        .finally(() => {
          this.active.delete(task.id);
          this.drain();
          if (this.pending.length === 0 && this.active.size === 0) this.emit('idle');
        });
    }
  }
}

module.exports = { AIQueue };