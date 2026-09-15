import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import { parseResumeOptimizerResponse } from '../resume-optimizer.js';

async function getFreePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function startMockProvider({ firstResponseDelayMs = 0 } = {}) {
  let requestCount = 0;
  const server = http.createServer(async (request, response) => {
    requestCount += 1;
    const responseDelayMs = requestCount === 1 ? firstResponseDelayMs : 0;
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (responseDelayMs) {
      await new Promise(resolve => setTimeout(resolve, responseDelayMs));
    }
    if (body.stream) {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.write('data: {"choices":[{"delta":{"content":"mock: "}}]}\n\n');
      response.write(`data: {"choices":[{"delta":{"content":${JSON.stringify(body.messages.at(-1).content)}}}]}\n\n`);
      response.end('data: [DONE]\n\n');
      return;
    }
    if (body.messages?.[0]?.content?.includes("SmartyAI's dedicated ATS resume optimization agent")) {
      const sourceText = body.messages.at(-1).content.split('\n\nTARGET JOB DESCRIPTION:')[0].replace('SOURCE RESUME (the only allowed source of candidate facts):\n', '');
      const sourceResume = JSON.parse(sourceText);
      const optimizedResume = {
        ...sourceResume,
        headline: 'Backend Engineer | Node.js and MongoDB',
        summary: 'Backend engineer building reliable Node.js services and MongoDB data models.'
      };
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({
        optimizedResume,
        targetRole: 'Backend Engineer',
        summary: 'Aligned supported backend experience with the target role.',
        changes: [{ section: 'summary', before: sourceResume.summary, after: optimizedResume.summary, reason: 'Uses supported target terminology.', keywordsAddressed: ['Node.js', 'MongoDB'] }],
        missingEvidenceQuestions: ['Can you provide a supported reliability outcome?'],
        prioritizedKeywords: ['Node.js', 'MongoDB', 'reliable services']
      }) } }] }));
      return;
    }
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({
      choices: [{ message: { role: 'assistant', content: `mock: ${body.messages.at(-1).content}` } }]
    }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  server.getRequestCount = () => requestCount;
  return server;
}

function waitForProxy(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Proxy did not start')), 5_000);
    child.once('exit', code => reject(new Error(`Proxy exited with code ${code}`)));
    child.stdout.on('data', chunk => {
      if (chunk.toString().includes('SmartyAI GLM proxy listening on http://')) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
}

test('email/password auth, API key access, purchase, quota, and OTP removal work end-to-end', async () => {
  const provider = await startMockProvider({ firstResponseDelayMs: 2_000 });
  const proxyPort = await getFreePort();
  const providerPort = provider.address().port;
  const proxy = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      PORT: String(proxyPort),
      MONGODB_URI: '',
      JWT_SECRET: 'product-test-secret',
      BEDROCK_MANTLE_API_KEY: 'test-provider-key',
      BEDROCK_MANTLE_ENDPOINT: `http://127.0.0.1:${providerPort}`,
      REQUESTS_PER_MINUTE: '120'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await waitForProxy(proxy);
    const baseUrl = `http://127.0.0.1:${proxyPort}`;
    const email = `test-${Date.now()}@example.com`;
    const json = response => response.json();

    const healthResponse = await fetch(`${baseUrl}/health`);
    assert.equal(healthResponse.status, 200);
    assert.equal((await json(healthResponse)).mode, 'fallback');

    const sameOriginDemoSession = await fetch(`${baseUrl}/api/demo/session`, {
      headers: { Referer: 'https://bhavishya.site/' }
    });
    assert.equal(sameOriginDemoSession.status, 200);

    const wwwDemoSession = await fetch(`${baseUrl}/api/demo/session`, {
      headers: { Referer: 'https://www.bhavishya.site/' }
    });
    assert.equal(wwwDemoSession.status, 200);

    const privateReferrerDemoSession = await fetch(`${baseUrl}/api/demo/session`, {
      headers: {
        'Sec-Fetch-Site': 'same-origin',
        'X-Forwarded-Host': 'bhavishya.site',
        'X-Forwarded-Proto': 'https'
      }
    });
    assert.equal(privateReferrerDemoSession.status, 200);

    const plansResponse = await fetch(`${baseUrl}/api/plans`);
    assert.equal(plansResponse.status, 200);
    const plans = await json(plansResponse);
    assert.deepEqual(plans.plans.map(plan => plan.key), ['trial', 'weekly', 'monthly', 'jobseeker']);
    assert.deepEqual(plans.plans.map(plan => plan.linkedinApplications), [0, 0, 10, 100]);
    assert.deepEqual(plans.plans.map(plan => plan.naukriApplications), [0, 0, 20, 100]);
    assert.equal(plans.plans[3].applicationsUnlimited, true);

    const register = await json(await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User', email, password: 'TestPass123' })
    }));
    assert.equal(register.success, true);
    assert.ok(register.token);
    assert.ok(register.apiKey);

    const login = await json(await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'TestPass123' })
    }));
    assert.equal(login.success, true);
    assert.equal(login.apiKey, register.apiKey);

    const authHeaders = { Authorization: `Bearer ${login.token}` };
    const profile = await json(await fetch(`${baseUrl}/api/auth/me`, { headers: authHeaders }));
    assert.equal(profile.user.email, email);
    assert.equal(profile.user.plan, 'trial');

    const unauthorizedContext = await fetch(`${baseUrl}/api/profile/context`);
    assert.equal(unauthorizedContext.status, 401);

    const resumeData = {
      name: 'Test User',
      text: 'Senior engineer with distributed systems experience.',
      profile: {
        summary: 'Backend-focused engineer',
        skills: ['Node.js', 'MongoDB'],
        experience: [{ company: 'Example Corp', title: 'Senior Engineer' }],
        education: [{ institution: 'Example University', degree: 'B.Tech' }]
      }
    };
    const savedResumeResponse = await fetch(`${baseUrl}/api/profile/resume`, {
      method: 'PUT',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: resumeData })
    });
    assert.equal(savedResumeResponse.status, 200);
    const savedResume = await json(savedResumeResponse);
    assert.deepEqual(savedResume.context.resume.data, resumeData);
    assert.equal(savedResume.context.resume.source, 'user-provided');

    const savedJobDescriptionResponse = await fetch(`${baseUrl}/api/profile/job-description`, {
      method: 'PUT',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobDescription: 'Build reliable Node.js services and own MongoDB data models.' })
    });
    assert.equal(savedJobDescriptionResponse.status, 200);

    const apiKeyContextResponse = await fetch(`${baseUrl}/api/profile/context`, {
      headers: { 'x-api-key': login.apiKey }
    });
    assert.equal(apiKeyContextResponse.status, 200);
    const apiKeyContext = await json(apiKeyContextResponse);
    assert.deepEqual(apiKeyContext.context.resume.data, resumeData);
    assert.equal(apiKeyContext.context.jobDescription.text, 'Build reliable Node.js services and own MongoDB data models.');
    assert.ok(apiKeyContext.context.updatedAt);

    const atsDraft = {
      name: 'Test User',
      summary: 'Backend-focused engineer',
      skills: ['Node.js', 'MongoDB'],
      experience: ['Built reliable services for 100 customers.']
    };
    const savedDraftResponse = await fetch(`${baseUrl}/api/profile/resume/ats-draft`, {
      method: 'PUT',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ draft: atsDraft, jobDescription: 'Build reliable Node.js services.' })
    });
    assert.equal(savedDraftResponse.status, 200);
    const savedDraft = await json(savedDraftResponse);
    assert.deepEqual(savedDraft.atsDraft.data, atsDraft);

    const contextWithDraft = await json(await fetch(`${baseUrl}/api/profile/context`, { headers: authHeaders }));
    assert.deepEqual(contextWithDraft.context.atsDraft.data, atsDraft);
    assert.equal(contextWithDraft.context.atsDraft.jobDescription, 'Build reliable Node.js services.');
    assert.ok(contextWithDraft.context.atsDraft.updatedAt);

    const invalidResume = await fetch(`${baseUrl}/api/profile/resume`, {
      method: 'PUT',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: 'not-an-object' })
    });
    assert.equal(invalidResume.status, 400);

    const oversizedResume = await fetch(`${baseUrl}/api/profile/resume`, {
      method: 'PUT',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { text: 'x'.repeat(5 * 1024 * 1024) } })
    });
    assert.equal(oversizedResume.status, 413);

    const secondRegistration = await json(await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Other User', email: `other-${email}`, password: 'TestPass123' })
    }));
    const isolatedContext = await json(await fetch(`${baseUrl}/api/profile/context`, {
      headers: { Authorization: `Bearer ${secondRegistration.token}` }
    }));
    assert.equal(isolatedContext.context.resume, null);
    assert.equal(isolatedContext.context.jobDescription, null);
    assert.equal(isolatedContext.context.atsDraft, null);

    const apiKey = await json(await fetch(`${baseUrl}/api/auth/api-key`, {
      method: 'POST', headers: authHeaders
    }));
    assert.equal(apiKey.success, true);
    assert.equal(apiKey.apiKey, login.apiKey);

    const purchase = await json(await fetch(`${baseUrl}/api/subscription/purchase`, {
      method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ planKey: 'monthly' })
    }));
    assert.equal(purchase.success, true);
    assert.equal(purchase.plan.key, 'monthly');

    const activatedProfile = await json(await fetch(`${baseUrl}/api/auth/me`, { headers: authHeaders }));
    assert.equal(activatedProfile.user.plan, 'monthly');
    assert.equal(activatedProfile.user.payment.status, 'paid');
    assert.equal(activatedProfile.user.payment.provider, 'manual');

    const messages = [
      { role: 'system', content: 'Answer briefly.' },
      { role: 'user', content: 'hello' }
    ];
    const chatStartedAt = Date.now();
    const jwtChat = await json(await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages })
    }));
    assert.equal(jwtChat.choices[0].message.content, 'mock: hello');
    assert.ok(Date.now() - chatStartedAt < 1_500, 'hedged provider request should bypass a stalled connection');
    assert.equal(provider.getRequestCount(), 2);

    const keyChatResponse = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST', headers: { 'x-api-key': login.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages })
    });
    assert.equal(keyChatResponse.status, 200);

    const streamChatResponse = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST', headers: { 'x-api-key': login.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, stream: true })
    });
    assert.equal(streamChatResponse.status, 200);
    assert.match(streamChatResponse.headers.get('content-type'), /^text\/event-stream/);
    const streamedChat = await streamChatResponse.text();
    assert.match(streamedChat, /mock: /);
    assert.match(streamedChat, /hello/);
    assert.match(streamedChat, /\[DONE\]/);

    const optimizerResume = {
      name: 'Test User', email, phone: '555-0100', location: 'Remote', headline: 'Engineer',
      summary: 'Backend-focused engineer', skills: ['Node.js', 'MongoDB'],
      experience: ['Built reliable services for 100 customers.'], education: ['B.Tech'],
      projects: [], achievements: [], certifications: [], languages: ['English'], links: []
    };
    const optimizationResponse = await fetch(`${baseUrl}/api/resume/optimize`, {
      method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume: optimizerResume, jobDescription: 'Backend Engineer needed to build reliable Node.js services and own MongoDB data models.' })
    });
    assert.equal(optimizationResponse.status, 200);
    const optimization = await json(optimizationResponse);
    assert.equal(optimization.promptVersion, 'ats-resume-agent-v1');
    assert.equal(optimization.targetRole, 'Backend Engineer');
    assert.match(optimization.optimizedResume.summary, /reliable Node\.js services/);
    assert.deepEqual(Object.keys(optimization.optimizedResume).sort(), Object.keys(optimizerResume).sort());
    assert.ok(optimization.changes.length > 0);

    for (const endpoint of ['send-otp', 'resend-otp', 'verify-otp']) {
      const otpResponse = await fetch(`${baseUrl}/api/auth/${endpoint}`, { method: 'POST' });
      assert.equal(otpResponse.status, 410);
      const otp = await json(otpResponse);
      assert.equal(otp.success, false);
      assert.match(otp.message, /disabled/i);
    }
  } finally {
    proxy.kill();
    await new Promise(resolve => provider.close(resolve));
  }
});

test('resume optimizer rejects cosmetic rewrites and unsupported numbers', () => {
  const sourceResume = {
    name: 'Test User', email: 'test@example.com', phone: '', location: '', headline: 'Engineer',
    summary: 'Built reliable services', skills: ['Node.js'], experience: [], education: [],
    projects: [], achievements: [], certifications: [], languages: [], links: []
  };
  const response = optimizedResume => JSON.stringify({
    optimizedResume,
    targetRole: 'Backend Engineer',
    summary: 'Optimization result',
    changes: [{ section: 'summary', before: sourceResume.summary, after: optimizedResume.summary, reason: 'ATS alignment', keywordsAddressed: [] }],
    missingEvidenceQuestions: [],
    prioritizedKeywords: []
  });

  assert.throws(
    () => parseResumeOptimizerResponse(response({ ...sourceResume, summary: 'Built reliable services.' }), sourceResume),
    /RESUME_AGENT_NO_MEANINGFUL_CHANGE/
  );
  assert.throws(
    () => parseResumeOptimizerResponse(response({ ...sourceResume, summary: 'Built reliable services for 500 customers' }), sourceResume),
    /RESUME_AGENT_UNSUPPORTED_FACT/
  );
});
