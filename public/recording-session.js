(() => {
  const VIDEO_SEGMENT_MS = 30_000;
  const TARGET_SAMPLE_RATE = 16_000;
  const state = {
    active: false,
    paused: false,
    startedAt: null,
    pausedAt: null,
    pausedDuration: 0,
    timer: null,
    microphoneStream: null,
    screenStream: null,
    audioPipelines: [],
    videoRecorder: null,
    videoSegmentTimer: null,
    stoppingVideo: null,
    liveTurnKey: null,
    utteranceAssembler: null
  };

  const elements = {};

  function setActive(active) {
    state.active = active;
    elements.button.classList.toggle('active', active);
    elements.button.classList.remove('paused');
    elements.button.textContent = 'REC';
    elements.button.setAttribute('aria-label', active ? 'Recording session active' : 'Start recording session');
    elements.button.dataset.tooltip = active ? 'Recording session active' : 'Start recording session';
    elements.elapsed.hidden = !active;
    elements.pause.hidden = !active;
    elements.stop.hidden = !active;
    elements.pause.disabled = !active;
    elements.stop.disabled = !active;
    if (!active) {
      elements.strip.hidden = true;
      elements.liveText.textContent = '';
      state.liveTurnKey = null;
    }
    const conflictingControls = [document.getElementById('btn-mic'), document.getElementById('btn-system-audio-capture')];
    conflictingControls.forEach(control => {
      if (control) control.disabled = active;
    });
  }

  function updateElapsed() {
    if (!state.startedAt) return;
    const end = state.paused ? state.pausedAt : Date.now();
    const elapsedSeconds = Math.max(0, Math.floor((end - state.startedAt - state.pausedDuration) / 1000));
    const hours = String(Math.floor(elapsedSeconds / 3600)).padStart(2, '0');
    const minutes = String(Math.floor(elapsedSeconds % 3600 / 60)).padStart(2, '0');
    const seconds = String(elapsedSeconds % 60).padStart(2, '0');
    elements.elapsed.textContent = elapsedSeconds >= 3600 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
  }

  function updateLiveTranscript(payload) {
    const text = String(payload?.text || '').trim();
    if (!text || payload.speaker !== 'interviewer') return;
    const speaker = 'interviewer';
    const liveTurnKey = `${speaker}:${payload.startedAt || payload.turnId || ''}`;
    const isNewTurn = state.liveTurnKey !== liveTurnKey;
    state.liveTurnKey = liveTurnKey;
    elements.strip.dataset.speaker = speaker;
    elements.liveSpeaker.textContent = speaker === 'interviewer' ? 'INTERVIEWER' : 'YOU';
    elements.liveText.textContent = text;
    elements.strip.hidden = false;
    if (!isNewTurn && elements.liveText.classList.contains('is-moving')) return;
    elements.liveText.classList.remove('is-moving');
    requestAnimationFrame(() => requestAnimationFrame(() => elements.liveText.classList.add('is-moving')));
  }

  function floatToPcm16(samples, inputSampleRate) {
    const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
    const outputLength = Math.max(1, Math.floor(samples.length / ratio));
    const output = new ArrayBuffer(outputLength * 2);
    const view = new DataView(output);
    for (let index = 0; index < outputLength; index += 1) {
      const start = Math.floor(index * ratio);
      const end = Math.max(start + 1, Math.min(samples.length, Math.floor((index + 1) * ratio)));
      let sum = 0;
      for (let sourceIndex = start; sourceIndex < end; sourceIndex += 1) sum += samples[sourceIndex];
      const sample = Math.max(-1, Math.min(1, sum / (end - start)));
      view.setInt16(index * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
    }
    return output;
  }

  async function attachAudioStream(stream, source) {
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) throw new Error(`No ${source} audio track was provided`);
    const context = new AudioContext();
    const input = context.createMediaStreamSource(new MediaStream(audioTracks));
    const processor = context.createScriptProcessor(4096, Math.min(2, processorChannelCount(input)), 1);
    const silentOutput = context.createGain();
    silentOutput.gain.value = 0;
    processor.onaudioprocess = event => {
      if (!state.active || state.paused) return;
      const audio = event.inputBuffer;
      const mono = new Float32Array(audio.length);
      for (let channel = 0; channel < audio.numberOfChannels; channel += 1) {
        const samples = audio.getChannelData(channel);
        for (let index = 0; index < samples.length; index += 1) mono[index] += samples[index] / audio.numberOfChannels;
      }
      const pcm = floatToPcm16(mono, context.sampleRate);
      window.overlayAPI.recording.sendAudioChunk(source, pcm, {
        sampleRate: TARGET_SAMPLE_RATE,
        channels: 1,
        timestamp: Date.now()
      });
    };
    input.connect(processor);
    processor.connect(silentOutput);
    silentOutput.connect(context.destination);
    await context.resume();
    state.audioPipelines.push({ context, input, processor });
  }

  function processorChannelCount() {
    return 2;
  }

  function chooseVideoMimeType() {
    return ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type)) || '';
  }

  function startVideoSegment() {
    if (!state.active || state.paused || !state.screenStream) return;
    const mimeType = chooseVideoMimeType();
    const recorder = new MediaRecorder(state.screenStream, mimeType ? { mimeType } : undefined);
    const chunks = [];
    state.videoRecorder = recorder;
    recorder.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () => {
      clearTimeout(state.videoSegmentTimer);
      if (state.active && !state.paused) startVideoSegment();
      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      state.stoppingVideo = blob.size
        ? blob.arrayBuffer().then(buffer => window.overlayAPI.recording.sendVideoSegment(buffer, { extension: 'webm' }))
        : Promise.resolve();
    };
    recorder.start();
    state.videoSegmentTimer = setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, VIDEO_SEGMENT_MS);
  }

  async function startRendererCapture(platform) {
    try {
      state.microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      await attachAudioStream(state.microphoneStream, 'microphone');
    } catch (error) {
      showRecordingError(error.message);
    }

    try {
      state.screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: platform === 'win32'
      });
      if (platform === 'win32') {
        await attachAudioStream(state.screenStream, 'system');
      }
      state.screenStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        showRecordingError('Screen recording was stopped by the operating system. Audio recording is still active.');
      });
      startVideoSegment();
    } catch (error) {
      showRecordingError(error.message);
    }
  }

  async function startRecording() {
    if (state.active) return;
    const consentConfirmed = window.confirm('Start local recording only if every participant has consented. Confirm that recording is authorized?');
    if (!consentConfirmed) return;
    elements.button.disabled = true;
    try {
      const result = await window.overlayAPI.recording.start({
        consentConfirmed: true,
        language: localStorage.getItem('selectedLanguage') || 'en'
      });
      if (!result.success) throw new Error(result.error || 'Could not start recording');
      if (result.platform === 'darwin' && !result.systemAudio?.success) {
        await window.overlayAPI.recording.stop();
        throw new Error(`System audio did not start: ${result.systemAudio?.error || 'check Screen Recording permission and restart SmartyAI'}`);
      }
      state.startedAt = Date.now();
      state.pausedDuration = 0;
      setActive(true);
      state.timer = setInterval(updateElapsed, 1000);
      updateElapsed();
      await startRendererCapture(result.platform);
    } catch (error) {
      showRecordingError(error.message);
      setActive(false);
    } finally {
      elements.button.disabled = false;
    }
  }

  async function pauseRecording() {
    const result = await window.overlayAPI.recording.pause();
    if (!result.success) return showRecordingError(result.error);
    state.paused = true;
    state.pausedAt = Date.now();
    if (state.videoRecorder?.state === 'recording') state.videoRecorder.stop();
    elements.button.textContent = 'PAUSED';
    elements.button.classList.add('paused');
    elements.pause.classList.add('resume');
    elements.pause.setAttribute('aria-label', 'Resume recording');
    elements.pause.dataset.tooltip = 'Resume recording';
    elements.strip.classList.add('paused');
  }

  async function resumeRecording() {
    const result = await window.overlayAPI.recording.resume();
    if (!result.success) return showRecordingError(result.error);
    state.pausedDuration += Date.now() - state.pausedAt;
    state.paused = false;
    state.pausedAt = null;
    elements.button.textContent = 'REC';
    elements.button.classList.remove('paused');
    elements.pause.classList.remove('resume');
    elements.pause.setAttribute('aria-label', 'Pause recording');
    elements.pause.dataset.tooltip = 'Pause recording';
    elements.strip.classList.remove('paused');
    startVideoSegment();
  }

  async function stopRendererCapture() {
    clearTimeout(state.videoSegmentTimer);
    if (state.videoRecorder && state.videoRecorder.state !== 'inactive') {
      await Promise.race([new Promise(resolve => {
        const previous = state.videoRecorder.onstop;
        state.videoRecorder.onstop = event => {
          previous?.(event);
          Promise.resolve(state.stoppingVideo).then(resolve, resolve);
        };
        state.videoRecorder.stop();
      }), new Promise(resolve => setTimeout(resolve, 1500))]);
    }
    for (const pipeline of state.audioPipelines) {
      pipeline.processor.disconnect();
      pipeline.input.disconnect();
      await pipeline.context.close().catch(() => {});
    }
    state.microphoneStream?.getTracks().forEach(track => track.stop());
    state.screenStream?.getTracks().forEach(track => track.stop());
    state.audioPipelines = [];
    state.microphoneStream = null;
    state.screenStream = null;
    state.videoRecorder = null;
  }

  async function stopRecording() {
    elements.stop.disabled = true;
    state.active = false;
    elements.button.textContent = 'STOPPING';
    try {
      try {
        await stopRendererCapture();
      } catch (error) {
        showRecordingError(error.message);
      }
      const result = await window.overlayAPI.recording.stop();
      if (!result.success) {
        const current = await window.overlayAPI.recording.getStatus();
        if (!current.success || current.status?.state !== 'IDLE') {
          throw new Error(result.error || 'Could not stop recording');
        }
      }
      state.utteranceAssembler.flush();
      clearInterval(state.timer);
      setActive(false);
      state.paused = false;
      elements.pause.classList.remove('resume');
    } catch (error) {
      showRecordingError(error.message);
      const current = await window.overlayAPI.recording.getStatus().catch(() => null);
      setActive(current?.status?.state !== 'IDLE');
    } finally {
      elements.stop.disabled = false;
    }
  }

  function showRecordingError(message) {
    if (typeof window.showError === 'function') window.showError(`Recording issue: ${message}`);
    else console.error('Recording issue:', message);
  }

  function handleRecordingEvent(event) {
    if (!event) return;
    if (event.type === 'turn-state' && event.payload?.speaker === 'interviewer') {
      if (event.payload.state === 'FINALIZING' && event.payload.willTranscribe !== false) {
        state.utteranceAssembler.markTranscriptionPending(event.payload.turnId);
      }
      state.utteranceAssembler.setInterviewerState(event.payload.state, event.payload.timestamp);
    } else if (event.type === 'turn-state' && event.payload?.speaker === 'candidate') {
      if (event.payload.state === 'SPEAKING') state.utteranceAssembler.onCandidateSpeechStart(event.payload.timestamp);
    } else if (event.type === 'partial-transcript') {
      updateLiveTranscript(event.payload);
    } else if (event.type === 'transcript') {
      updateLiveTranscript(event.payload);
      if (event.payload.speaker === 'interviewer' && event.payload.gate?.ok !== false && String(event.payload.text || '').trim()) {
        state.utteranceAssembler.push(event.payload);
      }
      if (event.payload.speaker === 'interviewer') state.utteranceAssembler.completeTranscription(event.payload.turnId);
    } else if (event.type === 'capture-error' || event.type === 'processing-error') {
      if (event.type === 'processing-error' && event.payload?.stage === 'transcription') {
        state.utteranceAssembler.completeTranscription(event.payload.turnId);
      }
      showRecordingError(event.payload.error);
    }
  }

  async function initialize() {
    Object.assign(elements, {
      button: document.getElementById('btn-record-session'),
      elapsed: document.getElementById('recording-elapsed'),
      pause: document.getElementById('btn-recording-pause'),
      stop: document.getElementById('btn-recording-stop'),
      strip: document.getElementById('recording-live-strip'),
      liveSpeaker: document.getElementById('recording-live-speaker'),
      liveText: document.getElementById('recording-live-text')
    });
    if (!elements.button || !window.overlayAPI?.recording) return;
    state.utteranceAssembler = new window.RecordingUtteranceAssembler({
      fallbackMs: window.recordingQuestionConfig?.fallbackMs ?? 1000,
      onComplete: payload => window.dispatchEvent(new CustomEvent('smarty-recording-interviewer-question', { detail: payload }))
    });
    elements.button.addEventListener('click', startRecording);
    elements.pause.addEventListener('click', () => state.paused ? resumeRecording() : pauseRecording());
    elements.stop.addEventListener('click', stopRecording);
    window.overlayAPI.recording.onEvent(handleRecordingEvent);

    const result = await window.overlayAPI.recording.getStatus();
    const incomplete = result.incompleteSessions?.[0];
    if (incomplete && window.confirm(`Recover previous recording from ${new Date(incomplete.createdAt).toLocaleString()}?`)) {
      const recovery = await window.overlayAPI.recording.recover(incomplete.sessionId);
      if (recovery.success && typeof window.showNotification === 'function') {
        window.showNotification('Previous recording recovered. Its local chunks and transcript events were preserved.', 'success');
      } else if (!recovery.success) {
        showRecordingError(recovery.error);
      }
    }
  }

  window.addEventListener('DOMContentLoaded', initialize);
})();
