import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import axios from 'axios';
import dotenv from 'dotenv';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { buildResumeOptimizerMessages, parseResumeOptimizerResponse } from './resume-optimizer.js';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(serverDirectory, '.env') });

const requiredEnvironment = ['BEDROCK_MANTLE_API_KEY'];

for (const name of requiredEnvironment) {
  if (!process.env[name]) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
}

const app = express();
const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || '0.0.0.0';
const issuer = process.env.OIDC_ISSUER;
const audience = process.env.OIDC_AUDIENCE;
const jwks = process.env.OIDC_JWKS_URL ? createRemoteJWKSet(new URL(process.env.OIDC_JWKS_URL)) : null;
const providerEndpoint = (process.env.BEDROCK_MANTLE_ENDPOINT || 'https://bedrock-mantle.ap-south-1.api.aws/v1').replace(/\/$/, '');
const providerModel = process.env.BEDROCK_MODEL || 'zai.glm-5';
const requestLimit = Number(process.env.REQUESTS_PER_MINUTE || 30);
const requestsBySubject = new Map();
const JWT_SECRET = process.env.JWT_SECRET || 'smartyai-dev-secret-change-me';
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
const MONGODB_URI = process.env.MONGODB_URI || '';
const CLIENT_ID = process.env.CLIENT_ID || '';
const CLIENT_SECRET = process.env.CLIENT_SECRET || 'smartyai-default-otp-secret';
const workspaceRoot = path.resolve(serverDirectory, '..');
const MAX_RESUME_CONTEXT_BYTES = 5 * 1024 * 1024;
const MAX_JOB_DESCRIPTION_BYTES = 512 * 1024;
const MAX_ATS_DRAFT_BYTES = 2 * 1024 * 1024;
const PROVIDER_HEDGE_DELAY_MS = 700;
const RESUME_PROVIDER_TIMEOUT_MS = Number(process.env.RESUME_PROVIDER_TIMEOUT_MS || 45_000);
const userSaveQueues = new Map();

const PLANS = {
  daily: { key: 'daily', name: 'Daily', price: 9, durationDays: 1, quota: 50, currency: 'INR', description: 'Best for quick daily practice' },
  weekly: { key: 'weekly', name: 'Weekly', price: 99, durationDays: 7, quota: 250, currency: 'INR', description: 'For steady improvement' },
  monthly: { key: 'monthly', name: 'Monthly', price: 999, durationDays: 30, quota: 1200, currency: 'INR', description: 'Best for regular interview prep' },
  yearly: { key: 'yearly', name: 'Yearly', price: 9999, durationDays: 365, quota: 15000, currency: 'INR', description: 'Best long-term value' }
};

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '6mb' }));
app.use('/downloads', express.static(path.join(workspaceRoot, 'dist'), {
  fallthrough: false,
  index: false
}));

app.get('/', (request, response) => {
  response.sendFile(path.join(workspaceRoot, 'public', 'marketing.html'));
});

async function connectDatabase() {
  if (!MONGODB_URI) {
    console.warn('No MONGODB_URI configured. Running without MongoDB persistence.');
    return;
  }

  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ MongoDB connected');

    const collection = mongoose.connection.db.collection('users');
    const indexes = await collection.indexes();
    const legacyPhoneIndex = indexes.find(index => index.name === 'phoneNumber_1');
    if (legacyPhoneIndex) {
      await collection.dropIndex('phoneNumber_1');
      console.warn('Dropped legacy users.phoneNumber_1 index after switching to email authentication.');
    }
  } catch (error) {
    console.warn('MongoDB connection failed, continuing in fallback mode:', error.message);
  }
}

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  name: { type: String, default: '' },
  apiKey: { type: String, unique: true, sparse: true, default: null },
  planKey: { type: String, enum: Object.keys(PLANS), default: 'daily' },
  planExpiresAt: { type: Date, default: null },
  messagesUsed: { type: Number, default: 0 },
  payment: {
    status: { type: String, enum: ['pending', 'paid', 'trial', 'failed'], default: 'pending' },
    planKey: { type: String, enum: Object.keys(PLANS), default: 'daily' },
    amount: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' },
    provider: { type: String, default: 'manual' },
    paidAt: { type: Date, default: null },
    receiptId: { type: String, default: '' }
  },
  profileContext: {
    resume: {
      data: { type: mongoose.Schema.Types.Mixed, default: null },
      source: { type: String, default: '' },
      syncedAt: { type: Date, default: null }
    },
    jobDescription: {
      text: { type: String, default: '' },
      syncedAt: { type: Date, default: null }
    },
    atsDraft: {
      data: { type: mongoose.Schema.Types.Mixed, default: null },
      jobDescription: { type: String, default: '' },
      updatedAt: { type: Date, default: null }
    },
    updatedAt: { type: Date, default: null }
  },
  lastLoginAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
}, { collection: 'users' });

const User = mongoose.models.User || mongoose.model('User', userSchema);
const fallbackUsers = new Map();
const usersByApiKey = new Map();

function cacheUser(user) {
  if (user?.apiKey) usersByApiKey.set(String(user.apiKey), user);
  return user;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function generateApiKey() {
  return crypto.randomBytes(24).toString('hex');
}

async function getFallbackUserByEmail(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return null;
  return fallbackUsers.get(normalizedEmail) || null;
}

async function findUserByEmail(email) {
  const normalizedEmail = normalizeEmail(email);
  if (mongoose.connection.readyState === 1) {
    return cacheUser(await User.findOne({ email: normalizedEmail }).exec());
  }
  return cacheUser(await getFallbackUserByEmail(normalizedEmail));
}

async function persistUser(user) {
  if (mongoose.connection.readyState === 1) {
    await user.save();
    return cacheUser(user);
  }
  fallbackUsers.set(user.email, user);
  return cacheUser(user);
}

function saveUser(user) {
  const key = String(user._id || user.email);
  const previous = userSaveQueues.get(key) || Promise.resolve();
  const persistence = previous.catch(() => {}).then(() => persistUser(user));
  userSaveQueues.set(key, persistence);
  persistence.finally(() => {
    if (userSaveQueues.get(key) === persistence) userSaveQueues.delete(key);
  }).catch(() => {});
  return persistence;
}

async function createUser(payload) {
  if (mongoose.connection.readyState === 1) {
    return cacheUser(await User.create(payload));
  }
  const user = {
    _id: crypto.randomUUID(),
    ...payload,
    createdAt: payload.createdAt || new Date()
  };
  fallbackUsers.set(user.email, user);
  return cacheUser(user);
}

async function getOrCreateUserByEmail(email, overrides = {}) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return null;

  if (mongoose.connection.readyState === 1) {
    let user = await User.findOne({ email: normalizedEmail }).exec();
    if (!user) {
      user = await User.create({
        email: normalizedEmail,
        passwordHash: overrides.passwordHash || bcrypt.hashSync('change-me', 10),
        name: overrides.name || '',
        apiKey: overrides.apiKey || generateApiKey(),
        planKey: overrides.planKey || 'daily',
        planExpiresAt: overrides.planExpiresAt || new Date(Date.now() + PLANS.daily.durationDays * 24 * 60 * 60 * 1000),
        messagesUsed: Number(overrides.messagesUsed ?? 0),
        lastLoginAt: overrides.lastLoginAt || new Date(),
        createdAt: new Date()
      });
    }
    return user;
  }

  const existing = fallbackUsers.get(normalizedEmail) || {};
  const user = {
    _id: existing._id || normalizedEmail,
    email: normalizedEmail,
    passwordHash: overrides.passwordHash || existing.passwordHash || bcrypt.hashSync('change-me', 10),
    name: overrides.name || existing.name || '',
    apiKey: overrides.apiKey || existing.apiKey || generateApiKey(),
    planKey: overrides.planKey || existing.planKey || 'daily',
    planExpiresAt: overrides.planExpiresAt || existing.planExpiresAt || new Date(Date.now() + PLANS.daily.durationDays * 24 * 60 * 60 * 1000),
    messagesUsed: Number(overrides.messagesUsed ?? existing.messagesUsed ?? 0),
    lastLoginAt: overrides.lastLoginAt || existing.lastLoginAt || new Date(),
    createdAt: existing.createdAt || new Date()
  };
  fallbackUsers.set(normalizedEmail, user);
  return user;
}

function sendJson(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

function serializedByteLength(value) {
  return Buffer.byteLength(JSON.stringify(value ?? null));
}

function getProfileContext(user) {
  const context = user.profileContext || {};
  return {
    resume: context.resume?.data ? {
      data: context.resume.data,
      source: context.resume.source || '',
      syncedAt: context.resume.syncedAt || null
    } : null,
    jobDescription: context.jobDescription?.text ? {
      text: context.jobDescription.text,
      syncedAt: context.jobDescription.syncedAt || null
    } : null,
    atsDraft: context.atsDraft?.data ? {
      data: context.atsDraft.data,
      jobDescription: context.atsDraft.jobDescription || '',
      updatedAt: context.atsDraft.updatedAt || null
    } : null,
    updatedAt: context.updatedAt || null
  };
}

function ensureProfileContext(user) {
  if (!user.profileContext) user.profileContext = {};
  if (!user.profileContext.resume) user.profileContext.resume = {};
  if (!user.profileContext.jobDescription) user.profileContext.jobDescription = {};
  if (!user.profileContext.atsDraft) user.profileContext.atsDraft = {};
  return user.profileContext;
}

async function readJson(request) {
  if (request.body && typeof request.body === 'object') {
    return request.body;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 6 * 1024 * 1024) throw new Error('REQUEST_TOO_LARGE');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function getPlanConfig(planKey) {
  return PLANS[planKey] || PLANS.monthly;
}

function validateChatRequest(body) {
  if (!body || !Array.isArray(body.messages) || body.messages.length < 2 || body.messages.length > 101) {
    throw new Error('INVALID_REQUEST');
  }
  const allowedRoles = new Set(['system', 'user', 'assistant']);
  let totalCharacters = 0;
  for (const message of body.messages) {
    if (!message || !allowedRoles.has(message.role) || typeof message.content !== 'string' || !message.content.trim()) {
      throw new Error('INVALID_REQUEST');
    }
    totalCharacters += message.content.length;
  }
  if (totalCharacters > 1_500_000) throw new Error('REQUEST_TOO_LARGE');
  return body.messages;
}

function enforceRateLimit(subject) {
  const now = Date.now();
  const cutoff = now - 60_000;
  const recent = (requestsBySubject.get(subject) || []).filter(timestamp => timestamp > cutoff);
  if (recent.length >= requestLimit) throw new Error('RATE_LIMITED');
  recent.push(now);
  requestsBySubject.set(subject, recent);
}

function createAccessToken(user) {
  return jwt.sign({
    sub: user._id.toString(),
    email: user.email,
    plan: user.planKey,
    exp: Math.floor(Date.now() / 1000) + (jwtExpiresIn.endsWith('d') ? Number(jwtExpiresIn.replace('d', '')) * 86400 : 7 * 86400)
  }, JWT_SECRET);
}

async function authenticateRequest(request) {
  const authorization = request.headers.authorization || '';
  const apiKey = request.headers['x-api-key'] || request.headers['X-API-Key'] || request.headers['api-key'] || '';

  if (authorization.startsWith('Bearer ')) {
    const token = authorization.slice('Bearer '.length);

    if (issuer && audience && jwks) {
      try {
        const { payload } = await jwtVerify(token, jwks, { issuer, audience });
        if (!payload.sub) throw new Error('UNAUTHORIZED');
        const user = mongoose.connection.readyState === 1
          ? await User.findOne({ _id: payload.sub }).exec()
          : [...fallbackUsers.values()].find(candidate => candidate._id.toString() === payload.sub);
        if (!user) throw new Error('UNAUTHORIZED');
        return { user, source: 'oidc' };
      } catch {
        // continue to JWT fallback
      }
    }

    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (!payload.email) throw new Error('UNAUTHORIZED');
      const user = await findUserByEmail(payload.email);
      if (!user) throw new Error('UNAUTHORIZED');
      return { user, source: 'jwt' };
    } catch {
      throw new Error('UNAUTHORIZED');
    }
  }

  if (apiKey) {
    const normalizedApiKey = String(apiKey).trim();
    const user = usersByApiKey.get(normalizedApiKey) || (mongoose.connection.readyState === 1
      ? cacheUser(await User.findOne({ apiKey: normalizedApiKey }).exec())
      : cacheUser([...fallbackUsers.values()].find(candidate => candidate.apiKey === normalizedApiKey)));
    if (!user) throw new Error('UNAUTHORIZED');
    return { user, source: 'api-key' };
  }

  throw new Error('UNAUTHORIZED');
}

function reserveUserMessage(user) {
  if (!user) return { allowed: true };

  const plan = getPlanConfig(user.planKey || 'daily');
  const now = new Date();
  const isExpired = !user.planExpiresAt || new Date(user.planExpiresAt) < now;

  if (isExpired) {
    user.planKey = 'daily';
    user.planExpiresAt = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);
  }

  if (user.messagesUsed >= plan.quota) {
    throw new Error('RATE_LIMITED');
  }

  user.messagesUsed += 1;
  return { allowed: true, plan, persistence: saveUser(user) };
}

async function fetchProviderWithHedge(url, options, timeoutMs) {
  const controllers = [new AbortController(), new AbortController()];
  const attempt = async index => {
    const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0
      ? setTimeout(() => controllers[index].abort(), timeoutMs)
      : null;
    try {
      const providerResponse = await fetch(url, { ...options, signal: controllers[index].signal });
      if (!providerResponse.ok) {
        await providerResponse.text().catch(() => '');
        throw new Error(`Provider returned HTTP ${providerResponse.status}`);
      }
      return { providerResponse, index };
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  };

  let hedgeTimer;
  const hedgedAttempt = new Promise((resolve, reject) => {
    hedgeTimer = setTimeout(() => attempt(1).then(resolve, reject), PROVIDER_HEDGE_DELAY_MS);
  });

  try {
    const winner = await Promise.any([attempt(0), hedgedAttempt]);
    controllers[1 - winner.index].abort();
    return winner.providerResponse;
  } finally {
    clearTimeout(hedgeTimer);
  }
}

async function handleChat(request, response) {
  const auth = await authenticateRequest(request);
  const user = auth.user;
  if (!user) throw new Error('UNAUTHORIZED');

  const reservation = reserveUserMessage(user);

  const body = await readJson(request);
  const messages = validateChatRequest(body);
  const stream = body.stream === true;
  const latestQuestion = messages.at(-1)?.content || '';
  const needsDetailedAnswer = /```|\b(code|coding|algorithm|implement|function|class|system design|design a|complexity|debug|sql|query)\b/i.test(latestQuestion);
  enforceRateLimit(user.email || user._id.toString());

  const providerRequest = fetchProviderWithHedge(`${providerEndpoint}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.BEDROCK_MANTLE_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: providerModel,
      messages,
      temperature: 0.2,
      max_tokens: needsDetailedAnswer ? 1200 : 500,
      thinking: { type: 'disabled' },
      stream
    })
  });
  reservation.persistence.catch(error => {
    console.error('Quota persistence failed', { subject: user.email, message: error.message });
  });
  const providerResponse = await providerRequest;

  if (!providerResponse.ok) {
    await providerResponse.text().catch(() => '');
    console.error('Provider request failed', { status: providerResponse.status, subject: user.email });
    sendJson(response, 502, { error: { message: 'AI provider request failed' } });
    return;
  }

  if (stream) {
    if (!providerResponse.body) {
      sendJson(response, 502, { error: { message: 'AI provider returned an invalid stream' } });
      return;
    }
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    for await (const chunk of providerResponse.body) response.write(chunk);
    response.end();
    return;
  }

  const providerBody = await providerResponse.json().catch(() => null);

  const content = providerBody?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    sendJson(response, 502, { error: { message: 'AI provider returned an invalid response' } });
    return;
  }

  sendJson(response, 200, { choices: [{ message: { role: 'assistant', content } }] });
}

async function handleResumeOptimization(request, response) {
  const { user } = await authenticateRequest(request);
  const body = await readJson(request);
  const resume = body?.resume;
  const jobDescription = typeof body?.jobDescription === 'string' ? body.jobDescription.trim() : '';
  if (!resume || typeof resume !== 'object' || Array.isArray(resume) || jobDescription.length < 40) {
    throw new Error('INVALID_REQUEST');
  }
  if (Buffer.byteLength(JSON.stringify(resume)) > MAX_ATS_DRAFT_BYTES || Buffer.byteLength(jobDescription) > MAX_JOB_DESCRIPTION_BYTES) {
    throw new Error('REQUEST_TOO_LARGE');
  }

  enforceRateLimit(user.email || user._id.toString());
  const reservation = reserveUserMessage(user);
  let providerResponse;
  try {
    providerResponse = await fetchProviderWithHedge(`${providerEndpoint}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.BEDROCK_MANTLE_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: providerModel,
        messages: buildResumeOptimizerMessages(resume, jobDescription),
        temperature: 0.1,
        max_tokens: 3500,
        thinking: { type: 'disabled' },
        stream: false
      })
    }, RESUME_PROVIDER_TIMEOUT_MS);
  } catch (error) {
    const failures = error instanceof AggregateError ? error.errors : [error];
    if (failures.some(failure => failure?.name === 'AbortError')) throw new Error('RESUME_AGENT_TIMEOUT');
    throw new Error('RESUME_AGENT_PROVIDER_FAILED');
  }
  reservation.persistence.catch(error => {
    console.error('Resume optimizer quota persistence failed', { subject: user.email, message: error.message });
  });

  const providerBody = await providerResponse.json().catch(() => null);
  const content = providerBody?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('RESUME_AGENT_INVALID_RESPONSE');
  const optimization = parseResumeOptimizerResponse(content, resume);
  sendJson(response, 200, optimization);
}

app.get('/health', (request, response) => {
  sendJson(response, 200, { status: 'ok', mode: MONGODB_URI ? 'mongo' : 'fallback' });
});

app.get('/api/plans', (request, response) => {
  const plans = Object.values(PLANS).map(plan => ({
    key: plan.key,
    name: plan.name,
    price: plan.price,
    currency: plan.currency,
    durationDays: plan.durationDays,
    quota: plan.quota,
    description: plan.description
  }));
  sendJson(response, 200, { plans });
});

app.post('/api/auth/register', async (request, response) => {
  try {
    const { name, email, password } = request.body || {};
    if (!name || !email || !password) {
      sendJson(response, 400, { error: { message: 'name, email and password are required' } });
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    if (normalizedEmail.length < 5 || !normalizedEmail.includes('@')) {
      sendJson(response, 400, { error: { message: 'valid email is required' } });
      return;
    }
    if (String(password).length < 6) {
      sendJson(response, 400, { error: { message: 'password must be at least 6 characters' } });
      return;
    }

    const existing = await findUserByEmail(normalizedEmail);
    if (existing) {
      sendJson(response, 409, { error: { message: 'User already exists' } });
      return;
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await createUser({
      email: normalizedEmail,
      name: String(name).trim(),
      passwordHash,
      apiKey: generateApiKey(),
      planKey: 'daily',
      planExpiresAt: new Date(Date.now() + PLANS.daily.durationDays * 24 * 60 * 60 * 1000),
      messagesUsed: 0,
      lastLoginAt: new Date()
    });

    const token = createAccessToken(user);
    sendJson(response, 200, {
      success: true,
      token,
      apiKey: user.apiKey,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        plan: user.planKey,
        apiKey: user.apiKey,
        messagesUsed: user.messagesUsed,
        quota: PLANS[user.planKey].quota
      }
    });
  } catch (error) {
    console.error('Register error', error);
    sendJson(response, 500, { error: { message: 'Registration failed' } });
  }
});

app.post('/api/auth/login', async (request, response) => {
  try {
    const { email, password } = request.body || {};
    if (!email || !password) {
      sendJson(response, 400, { error: { message: 'email and password are required' } });
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    const user = await findUserByEmail(normalizedEmail);
    if (!user) {
      sendJson(response, 401, { error: { message: 'Invalid credentials' } });
      return;
    }

    const passwordMatches = await bcrypt.compare(String(password), user.passwordHash || '');
    if (!passwordMatches) {
      sendJson(response, 401, { error: { message: 'Invalid credentials' } });
      return;
    }

    if (!user.apiKey) {
      user.apiKey = generateApiKey();
      await saveUser(user);
    }

    user.lastLoginAt = new Date();
    await saveUser(user);

    const token = createAccessToken(user);
    sendJson(response, 200, {
      success: true,
      token,
      apiKey: user.apiKey,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        plan: user.planKey,
        apiKey: user.apiKey,
        messagesUsed: user.messagesUsed,
        quota: PLANS[user.planKey].quota
      }
    });
  } catch (error) {
    console.error('Login error', error);
    sendJson(response, 500, { error: { message: 'Login failed' } });
  }
});

app.post('/api/auth/api-key', async (request, response) => {
  try {
    const auth = await authenticateRequest(request);
    const user = auth.user;
    if (!user) {
      sendJson(response, 401, { error: { message: 'Unauthorized' } });
      return;
    }

    user.apiKey = user.apiKey || generateApiKey();
    await saveUser(user);
    sendJson(response, 200, { success: true, apiKey: user.apiKey });
  } catch (error) {
    sendJson(response, 401, { error: { message: 'Unauthorized' } });
  }
});

app.get('/api/auth/me', async (request, response) => {
  try {
    const auth = await authenticateRequest(request);
    const user = auth.user;
    if (!user) {
      sendJson(response, 401, { error: { message: 'User not found' } });
      return;
    }

    sendJson(response, 200, {
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        plan: user.planKey,
        apiKey: user.apiKey,
        payment: user.payment || {
          status: 'pending',
          planKey: user.planKey || 'daily',
          amount: 0,
          currency: 'INR',
          provider: 'manual',
          paidAt: null,
          receiptId: ''
        },
        messagesUsed: user.messagesUsed,
        quota: PLANS[user.planKey]?.quota || 50,
        isAuthenticated: true
      }
    });
  } catch (error) {
    sendJson(response, 401, { error: { message: 'Unauthorized' } });
  }
});

app.get('/api/profile/context', async (request, response) => {
  try {
    const { user } = await authenticateRequest(request);
    sendJson(response, 200, { context: getProfileContext(user) });
  } catch {
    sendJson(response, 401, { error: { message: 'Unauthorized' } });
  }
});

app.put('/api/profile/resume', async (request, response) => {
  try {
    const { user } = await authenticateRequest(request);
    const resumeData = request.body?.data;
    if (!resumeData || typeof resumeData !== 'object' || Array.isArray(resumeData)) {
      sendJson(response, 400, { error: { message: 'Resume extraction data must be an object' } });
      return;
    }
    if (serializedByteLength(resumeData) > MAX_RESUME_CONTEXT_BYTES) {
      sendJson(response, 413, { error: { message: 'Resume extraction data is too large' } });
      return;
    }

    const context = ensureProfileContext(user);
    const now = new Date();
    context.resume.data = resumeData;
    context.resume.source = typeof request.body?.source === 'string'
      ? request.body.source.slice(0, 200)
      : 'smarty-ai-ten.vercel.app/api/resumeextract';
    context.resume.syncedAt = now;
    context.updatedAt = now;
    if (typeof user.markModified === 'function') user.markModified('profileContext');
    await saveUser(user);
    sendJson(response, 200, { success: true, context: getProfileContext(user) });
  } catch (error) {
    if (error.message === 'UNAUTHORIZED') {
      sendJson(response, 401, { error: { message: 'Unauthorized' } });
      return;
    }
    console.error('Resume context save failed', error);
    sendJson(response, 500, { error: { message: 'Unable to save resume context' } });
  }
});

app.put('/api/profile/job-description', async (request, response) => {
  try {
    const { user } = await authenticateRequest(request);
    const jobDescription = request.body?.jobDescription;
    if (typeof jobDescription !== 'string' || !jobDescription.trim()) {
      sendJson(response, 400, { error: { message: 'Job description is required' } });
      return;
    }
    if (Buffer.byteLength(jobDescription) > MAX_JOB_DESCRIPTION_BYTES) {
      sendJson(response, 413, { error: { message: 'Job description is too large' } });
      return;
    }

    const context = ensureProfileContext(user);
    const now = new Date();
    context.jobDescription.text = jobDescription;
    context.jobDescription.syncedAt = now;
    context.updatedAt = now;
    if (typeof user.markModified === 'function') user.markModified('profileContext');
    await saveUser(user);
    sendJson(response, 200, { success: true, context: getProfileContext(user) });
  } catch (error) {
    if (error.message === 'UNAUTHORIZED') {
      sendJson(response, 401, { error: { message: 'Unauthorized' } });
      return;
    }
    console.error('Job-description context save failed', error);
    sendJson(response, 500, { error: { message: 'Unable to save job description' } });
  }
});

app.put('/api/profile/resume/ats-draft', async (request, response) => {
  try {
    const { user } = await authenticateRequest(request);
    const draft = request.body?.draft;
    const jobDescription = request.body?.jobDescription ?? '';
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
      sendJson(response, 400, { error: { message: 'ATS draft must be an object' } });
      return;
    }
    if (typeof jobDescription !== 'string') {
      sendJson(response, 400, { error: { message: 'Job description must be text' } });
      return;
    }
    if (serializedByteLength(draft) > MAX_ATS_DRAFT_BYTES || Buffer.byteLength(jobDescription) > MAX_JOB_DESCRIPTION_BYTES) {
      sendJson(response, 413, { error: { message: 'ATS draft is too large' } });
      return;
    }

    const context = ensureProfileContext(user);
    const now = new Date();
    context.atsDraft.data = draft;
    context.atsDraft.jobDescription = jobDescription;
    context.atsDraft.updatedAt = now;
    context.updatedAt = now;
    if (typeof user.markModified === 'function') user.markModified('profileContext');
    await saveUser(user);
    sendJson(response, 200, { success: true, atsDraft: getProfileContext(user).atsDraft });
  } catch (error) {
    if (error.message === 'UNAUTHORIZED') {
      sendJson(response, 401, { error: { message: 'Unauthorized' } });
      return;
    }
    console.error('ATS draft save failed', error);
    sendJson(response, 500, { error: { message: 'Unable to save ATS draft' } });
  }
});

app.post('/api/subscription/purchase', async (request, response) => {
  try {
    const auth = await authenticateRequest(request);
    const user = auth.user;
    if (!user) {
      sendJson(response, 401, { error: { message: 'Unauthorized' } });
      return;
    }

    const requestedPlan = request.body?.planKey || 'daily';
    const selectedPlan = PLANS[requestedPlan];
    if (!selectedPlan) {
      sendJson(response, 400, { error: { message: 'Invalid plan' } });
      return;
    }

    const expiresAt = new Date(Date.now() + selectedPlan.durationDays * 24 * 60 * 60 * 1000);
    user.planKey = selectedPlan.key;
    user.planExpiresAt = expiresAt;
    user.messagesUsed = 0;
    user.payment = {
      status: 'paid',
      planKey: selectedPlan.key,
      amount: selectedPlan.price,
      currency: selectedPlan.currency,
      provider: 'manual',
      paidAt: new Date(),
      receiptId: `manual-${Date.now()}`
    };
    await saveUser(user);

    sendJson(response, 200, {
      success: true,
      plan: { key: user.planKey, name: selectedPlan.name, price: selectedPlan.price, quota: selectedPlan.quota },
      expiresAt,
      apiKey: user.apiKey
    });
  } catch (error) {
    console.error('Purchase failed', error);
    sendJson(response, 401, { error: { message: 'Unauthorized' } });
  }
});

app.post('/v1/chat/completions', async (request, response) => {
  try {
    await handleChat(request, response);
  } catch (error) {
    if (error.message === 'RATE_LIMITED') {
      sendJson(response, 429, { error: { message: 'Rate limit exceeded' } });
    } else if (error.message === 'REQUEST_TOO_LARGE') {
      sendJson(response, 413, { error: { message: 'Request too large' } });
    } else if (error.message === 'INVALID_REQUEST' || error instanceof SyntaxError) {
      sendJson(response, 400, { error: { message: 'Invalid request' } });
    } else if (error.message === 'UNAUTHORIZED' || error.code?.startsWith('ERR_JWT')) {
      sendJson(response, 401, { error: { message: 'Unauthorized' } });
    } else {
      console.error('Request failed', error);
      sendJson(response, 500, { error: { message: 'Internal server error' } });
    }
  }
});

app.post('/api/resume/optimize', async (request, response) => {
  try {
    await handleResumeOptimization(request, response);
  } catch (error) {
    if (error.message === 'RATE_LIMITED') {
      sendJson(response, 429, { error: { message: 'Rate limit exceeded' } });
    } else if (error.message === 'REQUEST_TOO_LARGE') {
      sendJson(response, 413, { error: { message: 'Resume or job description is too large' } });
    } else if (error.message === 'INVALID_REQUEST' || error instanceof SyntaxError) {
      sendJson(response, 400, { error: { message: 'A structured resume and target job description are required' } });
    } else if (error.message === 'UNAUTHORIZED' || error.code?.startsWith('ERR_JWT')) {
      sendJson(response, 401, { error: { message: 'Unauthorized' } });
    } else if (error.message === 'RESUME_AGENT_UNSUPPORTED_FACT') {
      sendJson(response, 422, { error: { message: 'The resume agent introduced an unsupported number, so the result was blocked' } });
    } else if (error.message === 'RESUME_AGENT_NO_MEANINGFUL_CHANGE') {
      sendJson(response, 422, { error: { message: 'The resume agent did not produce a meaningful ATS improvement' } });
    } else if (error.message === 'RESUME_AGENT_INVALID_RESPONSE') {
      sendJson(response, 502, { error: { message: 'The resume agent returned an invalid result' } });
    } else if (error.message === 'RESUME_AGENT_TIMEOUT') {
      sendJson(response, 504, { error: { message: 'The resume agent timed out. Try again in a moment' } });
    } else if (error.message === 'RESUME_AGENT_PROVIDER_FAILED') {
      sendJson(response, 502, { error: { message: 'The resume agent provider is temporarily unavailable' } });
    } else {
      console.error('Resume optimization failed', error);
      sendJson(response, 500, { error: { message: 'Resume optimization failed' } });
    }
  }
});

app.post('/api/auth/send-otp', async (request, response) => {
  sendJson(response, 410, {
    success: false,
    message: 'OTP flow disabled. Use email/password auth instead.'
  });
});

app.post('/api/auth/resend-otp', async (request, response) => {
  sendJson(response, 410, {
    success: false,
    message: 'OTP flow disabled. Use email/password auth instead.'
  });
});

app.post('/api/auth/verify-otp', async (request, response) => {
  sendJson(response, 410, {
    success: false,
    message: 'OTP flow disabled. Use email/password auth instead.'
  });
});

await connectDatabase();

app.listen(port, host, () => {
  console.log(`SmartyAI GLM proxy listening on http://${host}:${port}`);
});