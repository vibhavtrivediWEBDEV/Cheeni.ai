const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');

const backendUrl = process.env.SMARTYAI_LATENCY_BACKEND_URL || 'http://127.0.0.1:8080';
const temporaryUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'smartyai-latency-'));
app.setPath('userData', temporaryUserData);

app.whenReady().then(async () => {
  const secureStorage = require('../src/services/secureStorage');
  const registration = await axios.post(`${backendUrl}/api/auth/register`, {
    name: 'Latency Test',
    email: `latency-${Date.now()}@example.com`,
    password: 'Latency123'
  });
  secureStorage.writeJson(path.join(temporaryUserData, 'backend.json'), {
    url: backendUrl,
    apiKey: registration.data.apiKey,
    token: registration.data.apiKey
  });

  const { chatWithGLMStream } = require('../chat-service');
  const history = [];
  const questions = [
    'What is an API?',
    'Why is it useful?',
    'yrr',
    'Write JavaScript code to reverse a string.'
  ];
  const timings = [];

  for (const question of questions) {
    history.push({ role: 'user', content: question });
    const startedAt = performance.now();
    let firstChunkAt = 0;
    let chunkCount = 0;

    console.log(`QUESTION: ${question}`);
    const response = await chatWithGLMStream(question, chunk => {
      chunkCount += 1;
      if (!firstChunkAt) firstChunkAt = performance.now();
      console.log(`CHUNK ${chunkCount} @ ${Math.round(performance.now() - startedAt)}ms: ${JSON.stringify(chunk)}`);
    }, history, 'en');

    if (!response.trim() || !firstChunkAt) throw new Error('Streaming response was empty');
    if (question === 'yrr' && response !== 'Haan yaar, bolo.') throw new Error('Casual reply used stale model context');
    const timing = {
      question,
      firstChunkMs: Math.round(firstChunkAt - startedAt),
      completeMs: Math.round(performance.now() - startedAt),
      chunkCount,
      answerCharacters: response.length
    };
    timings.push(timing);
    history.push({ role: 'assistant', content: response });
    console.log(`ANSWER: ${response}`);
    console.log(`TIMING: ${JSON.stringify(timing)}`);
  }

  console.log(`SUMMARY: ${JSON.stringify(timings)}`);
  fs.rmSync(temporaryUserData, { recursive: true, force: true });
  app.exit(0);
}).catch(error => {
  console.error(error.message);
  fs.rmSync(temporaryUserData, { recursive: true, force: true });
  app.exit(1);
});