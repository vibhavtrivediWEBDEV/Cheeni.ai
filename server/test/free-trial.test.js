import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';

async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('new account gets 20 free AI requests before paid plans are required', async t => {
  let providerCalls = 0;
  const provider = http.createServer(async (request, response) => {
    providerCalls += 1;
    for await (const _chunk of request) {}
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({
      choices: [{ message: { role: 'assistant', content: 'Complete mock answer.' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100 }
    }));
  });
  await new Promise(resolve => provider.listen(0, '127.0.0.1', resolve));
  t.after(() => provider.close());

  const port = await freePort();
  const backend = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      MONGODB_URI: '',
      JWT_SECRET: 'free-trial-regression-secret',
      BEDROCK_MANTLE_API_KEY: 'mock-provider-key',
      BEDROCK_MANTLE_ENDPOINT: `http://127.0.0.1:${provider.address().port}`,
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      REQUESTS_PER_MINUTE: '1000',
      CREDIT_TOKENS_PER_CREDIT: '100'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  t.after(() => backend.kill());
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Backend startup timed out')), 10_000);
    backend.once('exit', code => { clearTimeout(timeout); reject(new Error(`Backend exited: ${code}`)); });
    backend.stdout.on('data', chunk => {
      if (chunk.toString().includes('SmartyAI GLM proxy listening')) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });

  const base = `http://127.0.0.1:${port}`;
  const registration = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Free Trial User', email: 'free-trial@example.test', password: 'FreeTrialPassword123' })
  });
  assert.equal(registration.status, 200);
  const registered = await registration.json();
  assert.equal(registered.user.plan, 'trial');
  assert.equal(registered.user.planExpiresAt, null);
  assert.equal(registered.user.trialRequestsLimit, 20);
  assert.equal(registered.user.trialRequestsRemaining, 20);
  const headers = { Authorization: `Bearer ${registered.token}`, 'Content-Type': 'application/json' };

  const capture = await fetch(`${base}/api/usage/consume`, {
    method: 'POST', headers, body: JSON.stringify({ action: 'screenshot' })
  });
  assert.equal(capture.status, 200);
  assert.equal((await capture.json()).cost, 0);

  for (let requestNumber = 1; requestNumber <= 20; requestNumber += 1) {
    const answer = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ messages: [{ role: 'user', content: `Trial question ${requestNumber}` }] })
    });
    assert.equal(answer.status, 200, `Free trial answer ${requestNumber} should succeed`);
    const result = await answer.json();
    assert.equal(result.choices[0].message.content, 'Complete mock answer.');
    assert.equal(result.billing.creditsCharged, 0);
    assert.equal(result.billing.freeTrialRequest, true);
  }

  const profile = await (await fetch(`${base}/api/auth/me`, { headers })).json();
  assert.equal(profile.user.trialRequestsUsed, 20);
  assert.equal(profile.user.trialRequestsRemaining, 0);
  assert.equal(profile.user.creditsUsed, 0);

  const exhausted = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ messages: [{ role: 'user', content: 'This is request 21' }] })
  });
  assert.equal(exhausted.status, 402);
  assert.match((await exhausted.json()).error.message, /20 free AI requests are used/i);
  assert.equal(providerCalls, 20, 'The blocked request must not reach the provider');
});
