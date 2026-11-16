const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { AudioTurnDetector } = require('../src/recording/audioTurnDetector');
const { AIQueue } = require('../src/recording/aiQueue');
const { RecordingSession } = require('../src/recording/recordingSession');
const { SessionStore } = require('../src/recording/sessionStore');
const { RecordingTurnDispatchQueue } = require('../public/recording-turn-dispatch-queue');
const { RecordingUtteranceAssembler } = require('../public/recording-utterance-assembler');
const { evaluateTranscript } = require('../src/recording/transcriptGate');

function pcm(durationMs, amplitude, sampleRate = 16_000) {
  const buffer = Buffer.alloc(Math.round(sampleRate * durationMs / 1000) * 2);
  for (let offset = 0; offset < buffer.length; offset += 2) buffer.writeInt16LE(amplitude, offset);
  return buffer;
}

function verifyTurnDetection() {
  const detector = new AudioTurnDetector({
    speaker: 'interviewer',
    config: { minSpeechMs: 100, endSilenceMs: 300, preRollMs: 200, maxTurnMs: 10_000, partialIntervalMs: 150, partialMinSpeechMs: 100, rmsThreshold: 0.01 }
  });
  const states = [];
  const turns = [];
  const partials = [];
  detector.on('state', event => states.push(event.state));
  detector.on('turn', turn => turns.push(turn));
  detector.on('partial', partial => partials.push(partial));

  detector.push(pcm(100, 0), { sampleRate: 16_000, timestamp: 0 });
  detector.push(pcm(150, 3000), { sampleRate: 16_000, timestamp: 100 });
  detector.push(pcm(200, 0), { sampleRate: 16_000, timestamp: 250 });
  detector.push(pcm(100, 3000), { sampleRate: 16_000, timestamp: 450 });
  assert.strictEqual(turns.length, 0, 'speech interruption must keep the current turn open');
  detector.push(pcm(300, 0), { sampleRate: 16_000, timestamp: 550 });

  assert.strictEqual(turns.length, 1, 'confirmed silence must finalize one turn');
  assert.strictEqual(turns[0].speaker, 'interviewer');
  assert.strictEqual(partials.length, 1, 'active speech must emit one bounded partial snapshot');
  assert.strictEqual(partials[0].speaker, 'interviewer');
  assert.deepStrictEqual(states, ['SPEAKING', 'POSSIBLE_END', 'SPEAKING', 'POSSIBLE_END', 'FINALIZING', 'IDLE']);
  assert(turns[0].audio.length <= pcm(850, 0).length, 'turn memory must contain only pre-roll and the active turn');
}

function verifyTranscriptGate() {
  assert.strictEqual(evaluateTranscript('[Music]').ok, false, 'Whisper noise labels must be rejected');
  assert.strictEqual(evaluateTranscript('Thank you.').ok, false, 'standalone hallucinations must be rejected');
  assert.strictEqual(evaluateTranscript('...').ok, false, 'punctuation-only output must be rejected');
  for (const filler of ['Yes.', 'Right.', 'Got it.', 'mm-hmm', 'Okay.']) {
    assert.strictEqual(evaluateTranscript(filler).ok, false, `standalone ${filler} must not trigger a question`);
  }
  assert.strictEqual(evaluateTranscript('Why?').ok, true, 'short legitimate questions must remain eligible');
  assert.strictEqual(evaluateTranscript('How would you approach this?').ok, true);
  assert.strictEqual(evaluateTranscript('Yes, how would you approach this?').ok, true);
}

function verifyProductionTurnBoundary() {
  const detector = new AudioTurnDetector({ speaker: 'interviewer' });
  const turns = [];
  detector.on('turn', turn => turns.push(turn));
  detector.push(pcm(300, 3000), { sampleRate: 16_000, timestamp: 0 });
  detector.push(pcm(600, 0), { sampleRate: 16_000, timestamp: 300 });
  detector.push(pcm(300, 3000), { sampleRate: 16_000, timestamp: 900 });
  assert.strictEqual(turns.length, 0, 'a normal sentence pause must not split an interviewer utterance');
  detector.push(pcm(900, 0), { sampleRate: 16_000, timestamp: 1200 });
  assert.strictEqual(turns.length, 1);
}

async function verifySkippedTurnDoesNotBlockQuestion() {
  const completed = [];
  const assembler = new RecordingUtteranceAssembler({
    onComplete: utterance => completed.push(utterance),
    fallbackMs: 20,
    explicitQuestionMs: 20
  });
  const detector = new AudioTurnDetector({ speaker: 'interviewer' });
  let turnNumber = 0;
  detector.on('state', event => {
    if (event.state === 'SPEAKING') turnNumber += 1;
    if (event.state === 'FINALIZING' && event.willTranscribe !== false) {
      assembler.markTranscriptionPending(`turn-${turnNumber}`);
    }
    assembler.setInterviewerState(event.state, event.timestamp);
  });
  detector.on('turn', () => {
    assembler.push({ sessionId: 'session-1', turnId: `turn-${turnNumber}`, text: 'How does this work?' });
    assembler.completeTranscription(`turn-${turnNumber}`);
  });
  detector.push(pcm(100, 3000), { sampleRate: 16_000 });
  detector.flush();
  detector.push(pcm(100, 3000), { sampleRate: 16_000 });
  detector.push(pcm(100, 3000), { sampleRate: 16_000 });
  detector.flush();
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.strictEqual(assembler.pendingFinalTurnIds.size, 0, 'skipped turns must not leave a pending transcription');
  assert.strictEqual(completed.length, 1, 'the next question must dispatch without pausing or stopping');
}

async function verifyTurnFinalizesWithoutTrailingChunks() {
  const detector = new AudioTurnDetector({ speaker: 'interviewer', config: { endSilenceMs: 30 } });
  const turns = [];
  detector.on('turn', turn => turns.push(turn));
  detector.push(pcm(200, 3000), { sampleRate: 16_000 });
  await new Promise(resolve => setTimeout(resolve, 15));
  detector.push(pcm(200, 3000), { sampleRate: 16_000 });
  assert.strictEqual(turns.length, 0, 'continued audio must keep the turn open');
  await new Promise(resolve => setTimeout(resolve, 45));
  assert.strictEqual(turns.length, 1, 'a stopped audio stream must finalize without pausing recording');
  assert.strictEqual(turns[0].reason, 'silence');
  detector.flush();
  assert.strictEqual(turns.length, 1, 'pausing later must not duplicate the question');
}

function verifyUtteranceAssembly() {
  const completed = [];
  const assembler = new RecordingUtteranceAssembler({ onComplete: utterance => completed.push(utterance), fallbackMs: 60_000 });
  assembler.push({ sessionId: 'session-1', turnId: 'turn-1', startedAt: 0, endedAt: 1000, text: 'How would you handle a conflict' });
  assembler.push({ sessionId: 'session-1', turnId: 'turn-2', startedAt: 4000, endedAt: 5000, text: 'a conflict with them?' });
  assert.strictEqual(completed.length, 0, 'adjacent fragments must wait for the conversational boundary');
  const utterance = assembler.flush();
  assert.strictEqual(utterance.text, 'How would you handle a conflict with them?');
  assert.strictEqual(utterance.turnId, 'turn-1+turn-2');
  assert.strictEqual(utterance.questionId, 'session-1:turn-1+turn-2');
  assert.strictEqual(completed.length, 1, 'one complete utterance must be dispatched once');
}

async function verifyCandidateTriggeredAssembly() {
  const completed = [];
  const assembler = new RecordingUtteranceAssembler({
    onComplete: utterance => completed.push(utterance),
    fallbackMs: 60_000,
    interviewerSilenceMs: 10,
    candidateDebounceMs: 5
  });
  const now = Date.now();
  assembler.setInterviewerState('SPEAKING', now - 500);
  assembler.setInterviewerState('POSSIBLE_END', now - 100);
  assembler.onCandidateSpeechStart(now - 50);
  assembler.markTranscriptionPending('turn-2');
  assembler.setInterviewerState('FINALIZING', now - 20);
  assembler.setInterviewerState('IDLE', now - 20);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.strictEqual(completed.length, 0, 'candidate speech must wait for final interviewer transcription');
  assembler.push({ sessionId: 'session-1', turnId: 'turn-1', startedAt: now - 1000, endedAt: now - 500, speechEndedAt: now - 100, text: 'What is event' });
  assembler.push({ sessionId: 'session-1', turnId: 'turn-2', startedAt: now - 400, endedAt: now - 20, speechEndedAt: now - 100, text: 'event delegation?' });
  assembler.completeTranscription('turn-2');
  assert.strictEqual(completed.length, 1);
  assert.strictEqual(completed[0].text, 'What is event delegation?');
  assert(Number.isFinite(completed[0].speechToDispatchMs), 'dispatch must include measured speech-end latency');
}

async function verifyQuestionFallback() {
  const completed = [];
  const assembler = new RecordingUtteranceAssembler({ onComplete: utterance => completed.push(utterance), fallbackMs: 15 });
  assembler.push({ sessionId: 'session-1', turnId: 'turn-1', text: 'Tell me about this design.' });
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.strictEqual(completed.length, 1, 'the fallback must dispatch when the candidate does not speak');
}

async function verifyQuestionDispatchWithoutStop() {
  const completed = [];
  const assembler = new RecordingUtteranceAssembler({ onComplete: utterance => completed.push(utterance) });
  assembler.setInterviewerState('SPEAKING');
  assembler.markTranscriptionPending('turn-1');
  assembler.setInterviewerState('FINALIZING');
  assembler.setInterviewerState('IDLE');
  assembler.push({ sessionId: 'session-1', turnId: 'turn-1', text: 'How does this work?' });
  assembler.completeTranscription('turn-1');
  assert.strictEqual(completed.length, 0, 'dispatch must wait briefly for adjacent transcript fragments');
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.strictEqual(completed.length, 1, 'a completed interviewer question must dispatch without Pause or Stop');
  assert.strictEqual(completed[0].text, 'How does this work?');
}

async function verifyExplicitQuestionFastPath() {
  const completed = [];
  const assembler = new RecordingUtteranceAssembler({ onComplete: utterance => completed.push(utterance) });
  assembler.setInterviewerState('SPEAKING');
  assembler.markTranscriptionPending('turn-1');
  assembler.setInterviewerState('IDLE');
  assembler.onCandidateSpeechStart();
  assert.strictEqual(completed.length, 0, 'candidate audio alone must not dispatch a question');
  assembler.push({ sessionId: 'session-1', turnId: 'turn-1', speaker: 'interviewer', text: 'How would you solve this?' });
  assembler.completeTranscription('turn-1');
  await new Promise(resolve => setTimeout(resolve, 700));
  assert.strictEqual(completed.length, 1, 'complete interviewer questions should dispatch before the one-second fallback');
  assert.strictEqual(completed[0].text, 'How would you solve this?');
}

async function verifyShortFragmentHandling() {
  const completed = [];
  const assembler = new RecordingUtteranceAssembler({ onComplete: utterance => completed.push(utterance), fallbackMs: 20, explicitQuestionMs: 20 });
  assembler.push({ sessionId: 'session-1', turnId: 'turn-1', text: 'Well' });
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.strictEqual(completed.length, 0, 'a short interviewer fragment must not become a GLM request');
  assembler.push({ sessionId: 'session-1', turnId: 'turn-2', text: 'How would you solve this?' });
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.strictEqual(completed.length, 1, 'the fragment should join the next question');
  assert.strictEqual(completed[0].text, 'Well How would you solve this?');
  assembler.push({ sessionId: 'session-1', turnId: 'turn-3', text: 'Uh' });
  await new Promise(resolve => setTimeout(resolve, 2600));
  assert.strictEqual(completed.length, 1, 'an isolated fragment must be dropped after the merge window');
  assembler.push({ sessionId: 'session-1', turnId: 'turn-4', text: 'Why?' });
  assert.strictEqual(assembler.flush()?.text, 'Why?', 'a genuine short question must still dispatch');
  assembler.push({ sessionId: 'session-1', turnId: 'turn-5', text: 'Explain recursion' });
  assert.strictEqual(assembler.flush()?.text, 'Explain recursion', 'a short direct prompt must still dispatch');
}

async function verifyAIQueue() {
  const completed = [];
  const stale = [];
  const queue = new AIQueue({
    worker: (task, signal) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(task.id), task.delay);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('aborted'));
      }, { once: true });
    })
  });
  queue.on('complete', event => completed.push(event.task.id));
  queue.on('stale', event => stale.push(event.task.id));
  assert(queue.enqueue({ id: 'question-1', delay: 50 }));
  assert(queue.enqueue({ id: 'question-2', delay: 1 }));
  assert.strictEqual(queue.enqueue({ id: 'question-2', delay: 1 }), false, 'duplicate requests must be rejected');
  await queue.idle();
  assert.deepStrictEqual(completed, ['question-2'], 'the newest question must run first after cancellation');
  assert.deepStrictEqual(stale, ['question-1'], 'the older active request must become stale');
}

async function verifyRecordingTurnDispatchQueue() {
  const dispatched = [];
  let releaseCurrent;
  const queue = new RecordingTurnDispatchQueue({
    worker: turn => new Promise(resolve => {
      dispatched.push(turn.turnId);
      releaseCurrent = resolve;
    })
  });

  for (let turn = 1; turn <= 5; turn += 1) {
    assert.strictEqual(queue.enqueue({ turnId: `turn-${turn}`, text: `Question ${turn}?` }), true);
  }
  assert.strictEqual(queue.enqueue({ turnId: 'turn-2', text: 'Duplicate question?' }), false);
  assert.strictEqual(queue.enqueue({ questionId: 'turn-1', turnId: 'different-turn', text: 'Same logical question?' }), false);
  assert.deepStrictEqual(dispatched, ['turn-1'], 'only one recording turn may dispatch while GLM is busy');

  for (let turn = 1; turn <= 5; turn += 1) {
    releaseCurrent(true);
    await new Promise(resolve => setImmediate(resolve));
  }
  await queue.idle();
  assert.deepStrictEqual(dispatched, ['turn-1', 'turn-2', 'turn-3', 'turn-4', 'turn-5']);
  assert.strictEqual(queue.pendingCount, 0);
  assert.strictEqual(queue.enqueue({ turnId: 'turn-2', text: 'Late duplicate?' }), false);
}

async function verifyLivePartialTranscription() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartyai-recording-partial-test-'));
  const store = new SessionStore(root);
  const partialEvents = [];
  const finalEvents = [];
  const session = new RecordingSession({
    store,
    config: {
      checkpointMs: 60_000,
      turnDetection: {
        minSpeechMs: 100,
        endSilenceMs: 300,
        preRollMs: 100,
        maxTurnMs: 5_000,
        partialIntervalMs: 100,
        partialMinSpeechMs: 100,
        rmsThreshold: 0.01
      }
    },
    transcribe: async (temporaryPath, _language, options = {}) => ({
      text: options.partial ? 'How does Node' : 'How does Node work?'
    }),
    generateCoaching: async () => null
  });
  session.on('partial-transcript', event => partialEvents.push(event));
  session.on('transcript', event => finalEvents.push(event));
  session.start({ consentConfirmedAt: new Date().toISOString(), systemSampleRate: 16_000 });
  session.ingestAudio('system', pcm(100, 3000), { sampleRate: 16_000, timestamp: 0 });
  session.ingestAudio('system', pcm(100, 3000), { sampleRate: 16_000, timestamp: 100 });
  await new Promise(resolve => setImmediate(resolve));
  assert.strictEqual(partialEvents.length, 1, 'active interviewer speech must emit a live partial transcript');
  assert.strictEqual(partialEvents[0].text, 'How does Node');
  assert.strictEqual(partialEvents[0].isFinal, false);
  session.ingestAudio('system', pcm(300, 0), { sampleRate: 16_000, timestamp: 200 });
  await session.stop();
  assert.strictEqual(finalEvents.length, 1, 'silence must produce one authoritative final transcript');
  assert.strictEqual(finalEvents[0].text, 'How does Node work?');
  assert.strictEqual(finalEvents[0].isFinal, true);
  assert.strictEqual(finalEvents[0].isQuestion, true);
  fs.rmSync(root, { recursive: true, force: true });
}

async function verifyFinalTranscriptionPriority() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartyai-recording-priority-test-'));
  const store = new SessionStore(root);
  const calls = [];
  const releases = [];
  const session = new RecordingSession({
    store,
    config: {
      checkpointMs: 60_000,
      turnDetection: {
        minSpeechMs: 100,
        endSilenceMs: 300,
        preRollMs: 100,
        maxTurnMs: 5_000,
        partialIntervalMs: 100,
        partialMinSpeechMs: 100,
        rmsThreshold: 0.01
      }
    },
    transcribe: (temporaryPath, _language, options = {}) => new Promise((resolve, reject) => {
      const type = options.partial ? 'partial' : 'final';
      calls.push(type);
      const release = () => resolve({ text: type === 'partial' ? 'partial' : 'Complete question?' });
      releases.push(release);
      options.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }),
    generateCoaching: async () => null
  });
  session.start({ consentConfirmedAt: new Date().toISOString(), systemSampleRate: 16_000 });
  session.ingestAudio('system', pcm(100, 3000), { sampleRate: 16_000, timestamp: 0 });
  session.ingestAudio('system', pcm(100, 3000), { sampleRate: 16_000, timestamp: 100 });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepStrictEqual(calls, ['partial']);
  session.ingestAudio('system', pcm(300, 0), { sampleRate: 16_000, timestamp: 200 });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepStrictEqual(calls, ['partial', 'final'], 'a final must start as soon as the stale partial is aborted');

  session.ingestAudio('microphone', pcm(200, 3000), { sampleRate: 16_000, timestamp: 500 });
  session.ingestAudio('microphone', pcm(300, 0), { sampleRate: 16_000, timestamp: 700 });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepStrictEqual(calls, ['partial', 'final', 'final'], 'candidate transcription must not block a new interviewer lane');
  releases[1]();
  await new Promise(resolve => setImmediate(resolve));
  releases[2]();
  await session.stop();
  fs.rmSync(root, { recursive: true, force: true });
}

async function verifySustainedRecording() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartyai-recording-sustained-test-'));
  const store = new SessionStore(root);
  const finalEvents = [];
  const session = new RecordingSession({
    store,
    config: {
      checkpointMs: 60_000,
      turnDetection: { minSpeechMs: 100, endSilenceMs: 300, preRollMs: 100, maxTurnMs: 5_000, rmsThreshold: 0.01 }
    },
    transcribe: async () => ({ text: 'Complete sustained interview question?' }),
    generateCoaching: async () => null
  });
  session.on('transcript', event => finalEvents.push(event));
  session.start({ consentConfirmedAt: new Date().toISOString(), systemSampleRate: 16_000 });
  for (let timestamp = 0; timestamp < 130_000; timestamp += 100) {
    const withinTurn = timestamp % 10_000;
    const amplitude = withinTurn < 500 ? 3000 : 0;
    session.ingestAudio('system', pcm(100, amplitude), { sampleRate: 16_000, timestamp });
  }
  await session.stop();
  assert.strictEqual(finalEvents.length, 13, 'recording must continue finalizing turns beyond two minutes');
  fs.rmSync(root, { recursive: true, force: true });
}

function verifyRendererContract() {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  const overlay = fs.readFileSync(path.join(__dirname, '..', 'public', 'index-stt-only.html'), 'utf8');
  const controller = fs.readFileSync(path.join(__dirname, '..', 'public', 'recording-session.js'), 'utf8');
  const recordingStyles = fs.readFileSync(path.join(__dirname, '..', 'public', 'recording-session.css'), 'utf8');

  assert.match(preload, /recording:\s*\{/);
  assert.match(preload, /sendAudioChunk:\s*\(source, audioBuffer, metadata\)/);
  assert.match(preload, /sendVideoSegment:\s*\(videoBuffer, metadata\)/);
  assert.match(overlay, /id="btn-record-session"/);
  assert.match(overlay, /id="recording-elapsed"/);
  assert.match(overlay, /id="btn-recording-pause"/);
  assert.match(overlay, /id="btn-recording-stop"/);
  assert.match(overlay, /id="recording-live-strip"/);
  assert.doesNotMatch(overlay, /id="recording-session-panel"/);
  assert.match(overlay, /smarty-recording-interviewer-question/);
  assert.match(overlay, /new window\.RecordingTurnDispatchQueue/);
  assert.match(overlay, /onAccepted: markAccepted/);
  assert.match(overlay, /src="recording-session\.js"/);
  assert.match(overlay, /src="recording-turn-dispatch-queue\.js"/);
  assert.match(controller, /window\.overlayAPI\.recording\.start/);
  assert.match(controller, /result\.platform === 'darwin' && !result\.systemAudio\?\.success/);
  assert.match(controller, /await window\.overlayAPI\.recording\.stop\(\);\s*throw new Error\(`System audio did not start:/);
  assert.match(controller, /current\.status\?\.state !== 'IDLE'/);
  assert.match(controller, /Promise\.race\(\[new Promise\(resolve => \{/);
  assert.match(controller, /await stopRendererCapture\(\);[\s\S]*?catch \(error\)[\s\S]*?await window\.overlayAPI\.recording\.stop\(\)/);
  assert.match(controller, /event\.type === 'partial-transcript'/);
  assert.match(controller, /event\.payload\.speaker === 'interviewer'/);
  assert.match(controller, /speaker === 'candidate'/);
  assert.match(controller, /event\.payload\.gate\?\.ok !== false/);
  assert.match(controller, /payload\.speaker !== 'interviewer'/);
  assert.match(controller, /utteranceAssembler\.markTranscriptionPending/);
  assert.match(controller, /event\.payload\.willTranscribe !== false/);
  assert.match(controller, /utteranceAssembler\.completeTranscription/);
  assert.match(controller, /state\.liveTurnKey !== liveTurnKey/);
  assert.match(recordingStyles, /data-speaker='interviewer'[\s\S]*#ffd166/);
  assert.match(main, /'partial-transcript'/);
  assert.match(main, /whisperProcess\.kill\('SIGTERM'\)/);
}

async function verifySessionLifecycle() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartyai-recording-test-'));
  const store = new SessionStore(root);
  let transcriptionCall = 0;
  const coachingEvents = [];
  const transcriptEvents = [];
  const errors = [];
  const session = new RecordingSession({
    store,
    config: {
      audioChunkMs: 500,
      checkpointMs: 60_000,
      maxContextTurns: 2,
      turnDetection: { minSpeechMs: 100, endSilenceMs: 300, preRollMs: 100, maxTurnMs: 5_000, rmsThreshold: 0.01 }
    },
    transcribe: async () => {
      transcriptionCall += 1;
      if (transcriptionCall === 2) throw new Error('injected Whisper failure');
      return { text: transcriptionCall === 1 ? 'Tell me about your last project?' : 'I built an HRMS.' };
    },
    generateCoaching: async context => ({ guidance: context.currentInterviewerTurn.text }),
    getVisualContext: async () => 'visible code'
  });
  session.on('coaching', event => coachingEvents.push(event));
  session.on('transcript', event => transcriptEvents.push(event));
  session.on('processing-error', event => errors.push(event));

  const started = session.start({
    language: 'en',
    displayId: 1,
    consentConfirmedAt: new Date().toISOString(),
    microphoneSampleRate: 16_000,
    systemSampleRate: 16_000
  });
  assert.strictEqual(started.state, 'RECORDING');
  session.ingestAudio('system', pcm(200, 3000), { sampleRate: 16_000, timestamp: 0 });
  session.ingestAudio('system', pcm(300, 0), { sampleRate: 16_000, timestamp: 200 });
  session.pause();
  assert.strictEqual(
    session.ingestAudio('system', pcm(100, 3000), { sampleRate: 16_000 }).accepted,
    false,
    'paused audio must be rejected'
  );
  session.resume();
  session.ingestAudio('microphone', pcm(200, 3000), { sampleRate: 16_000, timestamp: 600 });
  session.ingestAudio('microphone', pcm(300, 0), { sampleRate: 16_000, timestamp: 800 });

  for (let index = 0; index < 200; index += 1) {
    session.ingestAudio('system', pcm(100, 0), { sampleRate: 16_000, timestamp: 1_100 + index * 100 });
  }
  const completed = await session.stop();
  assert.strictEqual(completed.state, 'COMPLETED');
  assert.strictEqual(coachingEvents.length, 0, 'recording must not create a parallel coaching response');
  assert.strictEqual(transcriptEvents[0].isQuestion, true, 'an interviewer question must be tagged for the existing chat pipeline');
  assert.strictEqual(errors.length, 1, 'transcription failure must be isolated from recording');

  const manifest = JSON.parse(fs.readFileSync(path.join(completed.directory, 'session.json'), 'utf8'));
  assert.strictEqual(manifest.state, 'COMPLETED');
  assert(manifest.segments.system > 1, 'long audio must rotate across disk-backed chunks');
  assert(!fs.readdirSync(path.join(completed.directory, 'temp')).length, 'temporary turn audio must be cleaned up');
  const transcriptLines = fs.readFileSync(path.join(completed.directory, 'transcript', 'events.jsonl'), 'utf8').trim().split('\n');
  assert.strictEqual(transcriptLines.length, 2, 'successful and failed transcript events must both append');

  const incomplete = store.create({ consentConfirmedAt: new Date().toISOString() });
  store.checkpoint(incomplete, { state: 'RECORDING' });
  assert(store.listIncomplete().some(item => item.sessionId === incomplete.sessionId), 'restart must discover incomplete sessions');
  store.markRecovered(incomplete.sessionId);
  assert(!store.listIncomplete().some(item => item.sessionId === incomplete.sessionId), 'recovered sessions must leave the incomplete list');
  fs.rmSync(root, { recursive: true, force: true });
}

async function main() {
  verifyRendererContract();
  verifyTranscriptGate();
  verifyTurnDetection();
  verifyProductionTurnBoundary();
  await verifySkippedTurnDoesNotBlockQuestion();
  await verifyTurnFinalizesWithoutTrailingChunks();
  verifyUtteranceAssembly();
  await verifyCandidateTriggeredAssembly();
  await verifyQuestionFallback();
  await verifyQuestionDispatchWithoutStop();
  await verifyExplicitQuestionFastPath();
  await verifyShortFragmentHandling();
  await verifyAIQueue();
  await verifyRecordingTurnDispatchQueue();
  await verifyLivePartialTranscription();
  await verifyFinalTranscriptionPriority();
  await verifySustainedRecording();
  await verifySessionLifecycle();
  console.log('Recording lifecycle, bounded storage, VAD, recovery, failures, and AI queue verified');
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});