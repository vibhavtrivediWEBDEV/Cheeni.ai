const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AudioTurnDetector, DEFAULT_TURN_DETECTION_CONFIG } = require('./audioTurnDetector');
const { WavChunkWriter, createWavHeader } = require('./sessionStore');
const { AIQueue } = require('./aiQueue');
const { evaluateTranscript } = require('./transcriptGate');

const DEFAULT_RECORDING_CONFIG = Object.freeze({
  audioChunkMs: 30_000,
  checkpointMs: 5_000,
  maxContextTurns: 12,
  maxConcurrentAIRequests: 1,
  retainTurnAudio: false,
  turnDetection: DEFAULT_TURN_DETECTION_CONFIG
});

function wallClockLatencyMs(timestamp) {
  return Number.isFinite(timestamp) && timestamp >= 1_000_000_000_000
    ? Math.max(0, Date.now() - timestamp)
    : null;
}

class RecordingSession extends EventEmitter {
  constructor(options) {
    super();
    this.store = options.store;
    this.transcribe = options.transcribe;
    this.generateCoaching = options.generateCoaching;
    this.getVisualContext = options.getVisualContext || (async () => null);
    this.config = mergeConfig(options.config);
    this.state = 'IDLE';
    this.session = null;
    this.writers = new Map();
    this.detectors = new Map();
    this.transcript = [];
    this.pendingTranscriptions = new Set();
    this.pendingPartialTranscriptions = new Set();
    this.finalTranscriptionTails = new Map();
    this.pendingFinalTranscriptions = 0;
    this.partialStates = new Map();
    this.activeTurnIds = new Map();
    this.captureMetrics = new Map();
    this.videoSequence = 0;
    this.checkpointTimer = null;
    this.timings = new Map();
    this.aiQueue = new AIQueue({
      concurrency: this.config.maxConcurrentAIRequests,
      worker: (task, signal) => this.generateCoaching(task.context, signal, timing => this.markTiming(task.turnId, timing))
    });
    this.aiQueue.on('complete', ({ task, result }) => this.persistAIEvent(task, 'completed', { response: result }));
    this.aiQueue.on('stale', ({ task }) => this.persistAIEvent(task, 'stale'));
    this.aiQueue.on('error', ({ task, error }) => this.persistAIEvent(task, 'failed', { error: error.message }));
  }

  start(options = {}) {
    if (this.state !== 'IDLE') throw new Error('A recording session is already active');
    this.setState('STARTING');
    try {
      this.session = this.store.create({
        language: options.language || 'en',
        displayId: options.displayId ?? null,
        consentConfirmedAt: options.consentConfirmedAt,
        config: this.config
      });
    } catch (error) {
      this.state = 'IDLE';
      throw error;
    }
    this.language = options.language || 'en';
    this.profileContext = options.profileContext || {};
    this.initializeAudioSource('microphone', 'candidate', options.microphoneSampleRate || 16_000, 1);
    this.initializeAudioSource('system', 'interviewer', options.systemSampleRate || 48_000, options.systemChannels || 1);
    this.markTiming(null, 'captureStart');
    this.setState('RECORDING');
    this.checkpointTimer = setInterval(() => this.checkpoint(), this.config.checkpointMs);
    this.checkpointTimer.unref?.();
    return this.status();
  }

  ingestAudio(source, data, metadata = {}) {
    if (this.state === 'PAUSED') return { accepted: false, reason: 'paused' };
    if (this.state !== 'RECORDING') throw new Error('Recording is not active');
    const writer = this.writers.get(source);
    const detector = this.detectors.get(source);
    if (!writer || !detector) throw new Error('Invalid audio source');
    const buffer = Buffer.from(data);
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) throw new Error('Invalid audio chunk');
    this.trackCapture(source, buffer, metadata);
    writer.write(buffer);
    detector.push(buffer, {
      sampleRate: metadata.sampleRate || writer.sampleRate,
      channels: metadata.channels || writer.channels,
      timestamp: metadata.timestamp
    });
    return { accepted: true };
  }

  ingestVideoSegment(data, metadata = {}) {
    if (this.state === 'PAUSED') return { accepted: false, reason: 'paused' };
    if (this.state !== 'RECORDING') throw new Error('Recording is not active');
    const buffer = Buffer.from(data);
    if (buffer.length === 0 || buffer.length > 250 * 1024 * 1024) throw new Error('Invalid video segment');
    this.videoSequence += 1;
    this.store.writeVideoSegment(this.session, this.videoSequence, buffer, metadata.extension);
    this.session.manifest.segments.video = this.videoSequence;
    return { accepted: true, sequence: this.videoSequence };
  }

  pause() {
    if (this.state !== 'RECORDING') throw new Error('Recording is not active');
    for (const detector of this.detectors.values()) detector.flush();
    this.setState('PAUSED');
    return this.status();
  }

  resume() {
    if (this.state !== 'PAUSED') throw new Error('Recording is not paused');
    this.setState('RECORDING');
    return this.status();
  }

  async stop(options = {}) {
    if (!['RECORDING', 'PAUSED'].includes(this.state)) throw new Error('Recording is not active');
    this.setState('STOPPING');
    clearInterval(this.checkpointTimer);
    for (const detector of this.detectors.values()) detector.flush();
    for (const source of this.detectors.keys()) this.cancelPartialTranscription(source);
    for (const [source, writer] of this.writers) {
      const segments = writer.close();
      this.session.manifest.segments[source] = segments.length;
    }
    if (options.waitForProcessing !== false) {
      await Promise.allSettled([...this.pendingPartialTranscriptions]);
      await Promise.allSettled([...this.pendingTranscriptions]);
      await this.aiQueue.idle();
    } else {
      this.aiQueue.close();
    }
    this.state = 'COMPLETED';
    this.store.checkpoint(this.session, { state: 'COMPLETED', completedAt: new Date().toISOString() });
    const result = this.status();
    this.state = 'IDLE';
    return result;
  }

  status() {
    return {
      state: this.state,
      sessionId: this.session?.sessionId || null,
      directory: this.session?.directory || null,
      startedAt: this.session?.manifest?.createdAt || null,
      segments: this.session?.manifest?.segments || null
    };
  }

  initializeAudioSource(source, speaker, sampleRate, channels) {
    const writer = new WavChunkWriter(path.join(this.session.directory, 'audio', source), {
      sampleRate,
      channels,
      chunkDurationMs: this.config.audioChunkMs
    });
    const detector = new AudioTurnDetector({ speaker, config: this.config.turnDetection });
    detector.on('state', event => {
      if (event.state === 'SPEAKING' && !this.activeTurnIds.has(source)) {
        this.activeTurnIds.set(source, crypto.randomUUID());
        this.markTiming(this.activeTurnIds.get(source), 'speechStart', event.timestamp, { speaker, audioSource: source });
      }
      if (event.state === 'POSSIBLE_END') {
        this.markTiming(this.activeTurnIds.get(source), 'speechEnd', event.timestamp, { speaker, audioSource: source });
      }
      this.logLifecycle('TURN', {
        turnId: this.activeTurnIds.get(source),
        speaker,
        audioSource: source,
        eventType: event.state.toLowerCase(),
        state: this.state
      });
      this.emit('turn-state', { ...event, turnId: this.activeTurnIds.get(source), audioSource: source });
    });
    detector.on('partial', partial => this.queuePartialTranscription(source, writer, partial));
    detector.on('turn', turn => this.queueTranscription(source, writer, turn));
    this.writers.set(source, writer);
    this.detectors.set(source, detector);
  }

  queueTranscription(source, writer, turn) {
    this.cancelAllPartialTranscriptions();
    const turnId = this.activeTurnIds.get(source) || crypto.randomUUID();
    this.activeTurnIds.delete(source);
    const timing = { turnFinalized: Date.now() };
    this.timings.set(turnId, { ...this.timings.get(turnId), ...timing });
    this.logLifecycle('TURN', {
      turnId,
      speaker: turn.speaker,
      audioSource: source,
      eventType: 'finalize',
      state: this.state,
      latencyMs: wallClockLatencyMs(turn.endedAt)
    });
    const temporaryPath = path.join(this.session.directory, 'temp', `${turnId}.wav`);
    fs.writeFileSync(temporaryPath, Buffer.concat([
      createWavHeader(turn.audio.length, writer.sampleRate, writer.channels),
      turn.audio
    ]), { mode: 0o600 });
    this.pendingFinalTranscriptions += 1;
    this.logLifecycle('STT', {
      turnId,
      speaker: turn.speaker,
      audioSource: source,
      eventType: 'final-queued',
      state: this.state,
      queueDepth: this.pendingFinalTranscriptions
    });
    const previousTranscription = this.finalTranscriptionTails.get(source) || Promise.resolve();
    const task = previousTranscription
      .catch(() => {})
      .then(() => this.processTranscription({ ...turn, turnId, source, temporaryPath }));
    this.finalTranscriptionTails.set(source, task);
    this.pendingTranscriptions.add(task);
    task.finally(() => {
      this.pendingTranscriptions.delete(task);
      this.pendingFinalTranscriptions -= 1;
      if (this.finalTranscriptionTails.get(source) === task) this.finalTranscriptionTails.delete(source);
      if (this.pendingFinalTranscriptions === 0 && this.state === 'RECORDING') {
        for (const [pendingSource, partialState] of this.partialStates) {
          if (partialState.pending) this.startNextPartialTranscription(pendingSource, partialState.writer, partialState);
        }
      }
    });
  }

  queuePartialTranscription(source, writer, partial) {
    if (source !== 'system') return;
    let partialState = this.partialStates.get(source);
    if (!partialState) {
      partialState = { controller: null, generation: 0, pending: null, running: false, writer };
      this.partialStates.set(source, partialState);
    }
    partialState.writer = writer;
    partialState.pending = partial;
    if (partialState.running || this.pendingFinalTranscriptions > 0) return;
    this.startNextPartialTranscription(source, writer, partialState);
  }

  startNextPartialTranscription(source, writer, partialState) {
    const partial = partialState.pending;
    if (!partial || this.state !== 'RECORDING') return;
    partialState.pending = null;
    partialState.running = true;
    const generation = partialState.generation;
    const controller = new AbortController();
    partialState.controller = controller;
    const task = this.processPartialTranscription(source, writer, partial, generation, controller.signal);
    this.pendingPartialTranscriptions.add(task);
    task.finally(() => {
      this.pendingPartialTranscriptions.delete(task);
      partialState.running = false;
      if (partialState.controller === controller) partialState.controller = null;
      if (partialState.pending && this.state === 'RECORDING') {
        this.startNextPartialTranscription(source, writer, partialState);
      }
    });
  }

  async processPartialTranscription(source, writer, partial, generation, signal) {
    const partialState = this.partialStates.get(source);
    const temporaryPath = path.join(this.session.directory, 'temp', `partial-${source}-${crypto.randomUUID()}.wav`);
    fs.writeFileSync(temporaryPath, Buffer.concat([
      createWavHeader(partial.audio.length, writer.sampleRate, writer.channels),
      partial.audio
    ]), { mode: 0o600 });
    try {
      const result = await this.transcribe(temporaryPath, this.language, { signal, partial: true });
      if (signal.aborted || partialState.generation !== generation || this.state !== 'RECORDING') return;
      this.emit('partial-transcript', {
        sessionId: this.session.sessionId,
        turnId: this.activeTurnIds.get(source),
        speaker: partial.speaker,
        audioSource: source,
        startedAt: partial.startedAt,
        updatedAt: partial.updatedAt,
        text: result.text,
        isFinal: false
      });
      this.logLifecycle('STT', {
        turnId: this.activeTurnIds.get(source),
        speaker: partial.speaker,
        audioSource: source,
        transcript: result.text,
        eventType: 'partial',
        state: this.state,
        latencyMs: wallClockLatencyMs(partial.updatedAt)
      });
    } catch (error) {
      if (!signal.aborted) this.emit('partial-transcription-error', { source, error: error.message });
    } finally {
      fs.rmSync(temporaryPath, { force: true });
    }
  }

  cancelPartialTranscription(source) {
    const partialState = this.partialStates.get(source);
    if (!partialState) return;
    partialState.generation += 1;
    partialState.pending = null;
    partialState.controller?.abort();
  }

  cancelAllPartialTranscriptions() {
    for (const source of this.partialStates.keys()) this.cancelPartialTranscription(source);
  }

  async processTranscription(turn) {
    this.markTiming(turn.turnId, 'transcriptionStart');
    this.logLifecycle('STT', {
      turnId: turn.turnId,
      speaker: turn.speaker,
      audioSource: turn.source,
      eventType: 'final-start',
      state: this.state,
      queueWaitMs: Date.now() - (this.timings.get(turn.turnId)?.turnFinalized || Date.now()),
      queueDepth: this.pendingFinalTranscriptions
    });
    try {
      const result = await this.transcribe(turn.temporaryPath, this.language);
      this.markTiming(turn.turnId, 'transcriptionEnd');
      const timings = this.timings.get(turn.turnId) || {};
      const gate = evaluateTranscript(result.text);
      const isQuestion = turn.speaker === 'interviewer' && isQuestionOrPrompt(result.text);
      const event = {
        sessionId: this.session.sessionId,
        turnId: turn.turnId,
        speaker: turn.speaker,
        audioSource: turn.source,
        isQuestion,
        gate,
        isFinal: true,
        startedAt: turn.startedAt,
        endedAt: turn.endedAt,
        speechEndedAt: timings.speechEnd ?? null,
        turnFinalizedAt: timings.turnFinalized ?? null,
        transcriptionStartedAt: timings.transcriptionStart ?? null,
        transcriptionCompletedAt: timings.transcriptionEnd ?? null,
        text: result.text,
        confidence: result.confidence ?? null,
        createdAt: new Date().toISOString()
      };
      this.store.appendEvent(this.session, 'transcript/events.jsonl', event);
      this.transcript.push(event);
      this.transcript = this.transcript.slice(-this.config.maxContextTurns);
      this.logLifecycle('STT', {
        turnId: turn.turnId,
        speaker: turn.speaker,
        audioSource: turn.source,
        transcript: result.text,
        eventType: 'final',
        state: this.state,
        latencyMs: wallClockLatencyMs(turn.endedAt)
      });
      this.emit('transcript', event);
    } catch (error) {
      this.store.appendEvent(this.session, 'transcript/events.jsonl', {
        sessionId: this.session.sessionId,
        turnId: turn.turnId,
        speaker: turn.speaker,
        status: 'failed',
        error: error.message,
        createdAt: new Date().toISOString()
      });
      this.emit('processing-error', { stage: 'transcription', turnId: turn.turnId, error: error.message });
    } finally {
      if (!this.config.retainTurnAudio) fs.rmSync(turn.temporaryPath, { force: true });
    }
  }

  async enqueueCoaching(turn) {
    let visualContext = null;
    if (requiresVisualContext(turn.text)) {
      try {
        visualContext = await this.getVisualContext(this.session.manifest.displayId);
      } catch (error) {
        this.emit('processing-error', { stage: 'ocr', turnId: turn.turnId, error: error.message });
      }
    }
    const context = {
      role: this.profileContext.role || null,
      resume: this.profileContext.resume || null,
      jobDescription: this.profileContext.jobDescription || null,
      recentTurns: this.transcript.slice(-this.config.maxContextTurns),
      currentInterviewerTurn: turn,
      visualContext
    };
    this.aiQueue.enqueue({ id: turn.turnId, turnId: turn.turnId, context });
  }

  persistAIEvent(task, status, detail = {}) {
    const event = {
      sessionId: this.session.sessionId,
      turnId: task.turnId,
      status,
      ...detail,
      timings: this.timings.get(task.turnId) || {},
      createdAt: new Date().toISOString()
    };
    this.store.appendEvent(this.session, 'ai/events.jsonl', event);
    this.emit('coaching', event);
  }

  markTiming(turnId, name, timestamp = Date.now(), detail = {}) {
    if (turnId) {
      const timings = this.timings.get(turnId) || {};
      timings[name] = timestamp;
      this.timings.set(turnId, timings);
    }
    const event = { sessionId: this.session?.sessionId, turnId, name, timestamp, ...detail };
    if (this.session) this.store.appendEvent(this.session, 'timings.jsonl', event);
    this.emit('timing', event);
  }

  trackCapture(source, buffer, metadata) {
    const now = Date.now();
    const metrics = this.captureMetrics.get(source) || { startedAt: now, loggedAt: now, bytes: 0, chunks: 0 };
    metrics.bytes += buffer.length;
    metrics.chunks += 1;
    if (now - metrics.loggedAt >= 1_000) {
      const channels = metadata.channels || this.writers.get(source)?.channels || 1;
      this.logLifecycle('AUDIO', {
        speaker: source === 'system' ? 'interviewer' : 'candidate',
        audioSource: source,
        eventType: 'samples-received',
        state: this.state,
        samplesPerSecond: Math.round(metrics.bytes / 2 / channels * 1000 / (now - metrics.loggedAt)),
        chunks: metrics.chunks
      });
      metrics.loggedAt = now;
      metrics.bytes = 0;
      metrics.chunks = 0;
    }
    this.captureMetrics.set(source, metrics);
  }

  logLifecycle(channel, detail) {
    console.info(`[${channel}] ${JSON.stringify({
      timestamp: new Date().toISOString(),
      sessionId: this.session?.sessionId || null,
      turnId: null,
      speaker: null,
      audioSource: null,
      transcript: null,
      eventType: null,
      state: this.state,
      ...detail
    })}`);
  }

  checkpoint() {
    if (!this.session || !['RECORDING', 'PAUSED'].includes(this.state)) return;
    this.store.checkpoint(this.session, { state: this.state });
  }

  setState(state) {
    this.state = state;
    if (this.session) this.store.checkpoint(this.session, { state });
    this.emit('state', this.status());
  }
}

function mergeConfig(config = {}) {
  return {
    ...DEFAULT_RECORDING_CONFIG,
    ...config,
    turnDetection: { ...DEFAULT_TURN_DETECTION_CONFIG, ...config.turnDetection }
  };
}

function isQuestionOrPrompt(text) {
  return /\?|\b(tell me|describe|explain|why|how|what|when|where|who|walk me through|can you|could you|would you)\b/i.test(text || '');
}

function requiresVisualContext(text) {
  return /\b(screen|code|diagram|slide|shown|visible|this error|this query)\b/i.test(text || '');
}

module.exports = { RecordingSession, DEFAULT_RECORDING_CONFIG, isQuestionOrPrompt, requiresVisualContext };