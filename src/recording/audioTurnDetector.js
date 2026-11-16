const { EventEmitter } = require('events');

const DEFAULT_TURN_DETECTION_CONFIG = Object.freeze({
  minSpeechMs: 180,
  endSilenceMs: 900,
  preRollMs: 240,
  maxTurnMs: 45_000,
  partialIntervalMs: 600,
  partialMinSpeechMs: 350,
  rmsThreshold: 0.012
});

class AudioTurnDetector extends EventEmitter {
  constructor(options = {}) {
    super();
    this.config = { ...DEFAULT_TURN_DETECTION_CONFIG, ...options.config };
    this.speaker = options.speaker;
    this.state = 'IDLE';
    this.preRoll = [];
    this.preRollDurationMs = 0;
    this.turnChunks = [];
    this.speechDurationMs = 0;
    this.silenceDurationMs = 0;
    this.turnStartedAt = null;
    this.lastPartialAt = null;
    this.inactivityTimer = null;
  }

  push(chunk, metadata = {}) {
    if (!Buffer.isBuffer(chunk) || chunk.length === 0) return;
    const sampleRate = metadata.sampleRate;
    const channels = metadata.channels || 1;
    if (!Number.isInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000 || ![1, 2].includes(channels)) {
      throw new Error('Invalid PCM audio metadata');
    }
    const durationMs = chunk.length / (sampleRate * channels * 2) * 1000;
    const timestamp = Number.isFinite(metadata.timestamp) ? metadata.timestamp : Date.now();
    const speech = calculateRms(chunk) >= this.config.rmsThreshold;

    if (this.state === 'IDLE') {
      this.addPreRoll(chunk, durationMs);
      if (speech) {
        this.startTurn(timestamp, durationMs);
        this.scheduleInactivityFinalization();
      }
      return;
    }

    this.turnChunks.push(chunk);
    if (speech) {
      this.speechDurationMs += durationMs;
      this.silenceDurationMs = 0;
      if (this.state === 'POSSIBLE_END') this.setState('SPEAKING', timestamp);
    } else {
      this.silenceDurationMs += durationMs;
      if (this.state === 'SPEAKING') this.setState('POSSIBLE_END', timestamp);
    }

    const turnDurationMs = timestamp - this.turnStartedAt + durationMs;
    if (turnDurationMs >= this.config.maxTurnMs || this.silenceDurationMs >= this.config.endSilenceMs) {
      this.finalize(timestamp + durationMs, turnDurationMs >= this.config.maxTurnMs ? 'max-duration' : 'silence');
      return;
    }
    this.scheduleInactivityFinalization();
    this.emitPartial(timestamp + durationMs);
  }

  scheduleInactivityFinalization() {
    clearTimeout(this.inactivityTimer);
    this.inactivityTimer = setTimeout(() => {
      this.inactivityTimer = null;
      if (this.state !== 'IDLE') this.finalize(Date.now(), 'silence');
    }, this.config.endSilenceMs);
  }

  flush(timestamp = Date.now()) {
    clearTimeout(this.inactivityTimer);
    this.inactivityTimer = null;
    if (this.state !== 'IDLE') this.finalize(timestamp, 'flush');
  }

  addPreRoll(chunk, durationMs) {
    this.preRoll.push({ chunk, durationMs });
    this.preRollDurationMs += durationMs;
    while (this.preRoll.length > 1 && this.preRollDurationMs > this.config.preRollMs) {
      this.preRollDurationMs -= this.preRoll.shift().durationMs;
    }
  }

  startTurn(timestamp, firstSpeechDurationMs) {
    this.turnStartedAt = timestamp - this.preRollDurationMs;
    this.turnChunks = this.preRoll.map(item => item.chunk);
    this.preRoll = [];
    this.preRollDurationMs = 0;
    this.speechDurationMs = firstSpeechDurationMs;
    this.silenceDurationMs = 0;
    this.lastPartialAt = timestamp;
    this.setState('SPEAKING', timestamp);
  }

  emitPartial(updatedAt) {
    if (this.state !== 'SPEAKING' || this.speechDurationMs < this.config.partialMinSpeechMs) return;
    if (updatedAt - this.lastPartialAt < this.config.partialIntervalMs) return;
    this.lastPartialAt = updatedAt;
    this.emit('partial', {
      speaker: this.speaker,
      startedAt: this.turnStartedAt,
      updatedAt,
      audio: Buffer.concat(this.turnChunks)
    });
  }

  finalize(endedAt, reason) {
    clearTimeout(this.inactivityTimer);
    this.inactivityTimer = null;
    const willTranscribe = this.speechDurationMs >= this.config.minSpeechMs;
    this.setState('FINALIZING', endedAt, { willTranscribe });
    const audio = Buffer.concat(this.turnChunks);
    if (willTranscribe) {
      this.emit('turn', {
        speaker: this.speaker,
        startedAt: this.turnStartedAt,
        endedAt,
        reason,
        audio
      });
    }
    this.turnChunks = [];
    this.speechDurationMs = 0;
    this.silenceDurationMs = 0;
    this.turnStartedAt = null;
    this.lastPartialAt = null;
    this.setState('IDLE', endedAt);
  }

  setState(state, timestamp, detail = {}) {
    if (state === this.state) return;
    this.state = state;
    this.emit('state', { speaker: this.speaker, state, timestamp, ...detail });
  }
}

function calculateRms(buffer) {
  const samples = Math.floor(buffer.length / 2);
  if (samples === 0) return 0;
  let sum = 0;
  for (let offset = 0; offset + 1 < buffer.length; offset += 2) {
    const sample = buffer.readInt16LE(offset) / 32768;
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples);
}

module.exports = { AudioTurnDetector, DEFAULT_TURN_DETECTION_CONFIG, calculateRms };