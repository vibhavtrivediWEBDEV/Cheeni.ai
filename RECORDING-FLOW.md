# Recording Flow: Interview Audio to GLM

This note describes the current recording implementation, including what it does and does not do to distinguish an interviewer from the candidate or background sound.

## Current Flow

1. Starting a recording captures microphone audio as the `microphone` source and loopback/system audio as the `system` source. The recording engine assigns fixed labels: `microphone` becomes `candidate`, and `system` becomes `interviewer`. This is source labeling, not voice recognition or speaker diarization.
2. Audio is saved in rolling local audio chunks and also passed to an RMS-based voice-activity detector. The defaults are a `0.012` RMS threshold, at least `180 ms` of detected speech to keep a turn, `900 ms` of silence to end a turn, `240 ms` of pre-roll, and a `45 s` maximum turn.
3. Final turns from both sources are transcribed with the configured Whisper transcription function. While speech is active, partial transcription is only requested for the system source; partials update the live transcript but do not themselves trigger a GLM request.
4. Final transcripts are emitted with a `speaker` label derived from the capture source. An `isQuestion` flag is calculated for interviewer text using simple text patterns such as a question mark or phrases like “tell me,” “how,” or “describe.” This flag is metadata; it is not a reliable semantic classifier.
5. The renderer sends only non-empty transcripts labeled `interviewer` into the utterance assembler. Candidate microphone transcripts can be transcribed and recorded, but they are not sent into this automatic interviewer-question dispatch path.
6. The utterance assembler merges nearby transcript fragments (up to a `2.4 s` gap), removes some repeated overlapping words, and waits until speech has stopped and the `350 ms` settle timer expires. It then emits the `smarty-recording-interviewer-question` event.
7. The renderer's dispatch queue sends that text through the ordinary chat action (`sendToGLM(..., { action: 'chat' })`). It serializes requests, rejects duplicate turn IDs, and only runs when GLM is configured and no other chat generation is active.

## What “Skip My Audio” Means Today

The automatic dispatch filters by the assigned source label: turns from the microphone/candidate lane are not sent as interviewer questions. However, the application does not identify voices inside the system-audio lane. If the candidate's voice is present in loopback audio (for example, due to an audio route or echo), it is labeled `interviewer` and can be dispatched. The current behavior is therefore “send system-source transcripts, not microphone-source transcripts,” not “recognize and remove the candidate's voice.”

## Background Sound After a Question

- Quiet background audio below the RMS threshold contributes to silence. Once the detector sees `900 ms` of such silence, it finalizes the preceding turn.
- Sound above the threshold resets the silence timer. A loud continuous background sound can therefore keep a turn open, up to the `45 s` maximum.
- A separate sound that crosses the threshold for long enough can form another turn. The detector measures signal energy and duration; it does not distinguish speech from music, room noise, another speaker, or an interviewer.
- Whisper may return an empty transcript or hallucinate words for noisy audio. Empty text is ignored by the renderer, but any non-empty interviewer-labeled text is assembled and sent to GLM. The renderer does not check `isQuestion` before dispatch, so noise transcripts that happen not to look like questions can still be sent.
- If the noise is close to the question, the utterance assembler may combine the resulting transcript fragments; otherwise it can dispatch a separate transcript after the settle delay. Either outcome can produce a noisy or duplicate-looking prompt.

In short, there is currently no post-question noise classifier, confidence gate, voiceprint check, or required-question-mark gate in the automatic dispatch path. The silence timer and text transcription provide boundaries, but they do not guarantee that only interviewer questions reach GLM.

## Important Implementation Distinction

`RecordingSession` has a `generateCoaching` callback and an `enqueueCoaching` method, and `main.js` wires that callback to a coaching prompt builder. In the current recording path, finalized transcripts are emitted to the renderer, but `enqueueCoaching` has no caller. The automatic question dispatch described above uses the normal chat flow instead. Do not assume that resume/job-description coaching context is added by the unused recording coaching method; check the ordinary chat request/context path separately.

## Relevant Code

- `src/recording/recordingSession.js`: source labels, final/partial transcription, question metadata, transcript events.
- `src/recording/audioTurnDetector.js`: RMS voice-activity detection and turn boundaries.
- `public/recording-session.js`: accepts interviewer-labeled transcripts and assembles utterances.
- `public/recording-utterance-assembler.js`: fragment merging and settle behavior.
- `public/index-stt-only.html`: automatic dispatch event and GLM chat call.
- `main.js`: Whisper wiring and the separate, currently uncalled recording coaching callback.

## Verification

Run `npm run test:recording` to verify the recording engine, source-lane behavior, VAD boundaries, utterance assembly, dispatch queue, and lifecycle contracts. These checks do not establish speaker identity or prove that real-world background noise will be rejected; those require testing with actual captured audio and any future noise/speaker filtering.