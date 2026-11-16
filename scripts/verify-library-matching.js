const assert = require('node:assert/strict');
const Module = require('node:module');

process.env.SMARTYAI_BACKEND_URL = 'https://example.com';
process.env.SMARTYAI_BACKEND_TOKEN = 'test-token';

const examples = [
  { question: 'hrms general define diagram', answer: 'My exact approved HRMS answer' },
  { question: 'Tell me about my HRMS project', answer: 'My approved project answer' },
  { question: 'How did I implement attendance in HRMS?', answer: 'My approved attendance answer' },
  { question: 'Tell me about your experience', answer: 'My approved experience answer' }
];
const originalLoad = Module._load;
let failLibraryRequest = false;
Module._load = function load(request, parent, isMain) {
  if (request === 'electron') return { app: { isPackaged: true, getPath: () => '/tmp' } };
  if (request === './src/services/secureStorage' && parent?.filename.endsWith('chat-service.js')) return { exists: () => false };
  if (request === 'axios') return { get: async () => {
    if (failLibraryRequest) throw new Error('Library unavailable');
    return { data: { examples } };
  } };
  return originalLoad.call(this, request, parent, isMain);
};

let getApprovedLibraryAnswer;
try {
  ({ getApprovedLibraryAnswer } = require('../chat-service'));
} finally {
  Module._load = originalLoad;
}

(async () => {
  assert.equal((await getApprovedLibraryAnswer('hrms general define diagram')).answer, 'My exact approved HRMS answer');
  assert.equal(await getApprovedLibraryAnswer('What is HRMS?'), null);
  assert.equal(await getApprovedLibraryAnswer('How did I implement payroll in HRMS?'), null);
  assert.equal((await getApprovedLibraryAnswer('How did I implement attendance in HRMS?')).answer, 'My approved attendance answer');
  assert.equal((await getApprovedLibraryAnswer('Tell me about my HRMS project')).answer, 'My approved project answer');
  assert.equal((await getApprovedLibraryAnswer('exp')).answer, 'My approved experience answer');
  assert.equal(await getApprovedLibraryAnswer('What is React?'), null);
  failLibraryRequest = true;
  const originalNow = Date.now;
  Date.now = () => originalNow() + 60_000;
  try {
    await assert.rejects(getApprovedLibraryAnswer('hrms general define diagram'), /Could not check approved Library answers/);
  } finally {
    Date.now = originalNow;
  }
  console.log('Approved Library question matching verified');
})().catch(error => { console.error(error); process.exitCode = 1; });