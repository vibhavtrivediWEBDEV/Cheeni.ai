const assert = require('assert');
const {
  DEVELOPMENT_BACKEND_URL,
  PRODUCTION_BACKEND_URL,
  resolveBackendUrl
} = require('../src/config/backend');

const legacyUrl = 'https://2s24z27j-8080.inc1.devtunnels.ms';
const legacyRenderUrl = 'https://smarty-backend-em4h.onrender.com';

assert.strictEqual(resolveBackendUrl(undefined, { isPackaged: false }), DEVELOPMENT_BACKEND_URL);
assert.strictEqual(resolveBackendUrl(undefined, { isPackaged: true }), PRODUCTION_BACKEND_URL);
assert.strictEqual(resolveBackendUrl(legacyUrl, { isPackaged: true }), PRODUCTION_BACKEND_URL);
assert.strictEqual(resolveBackendUrl(`${legacyUrl}/`, { isPackaged: true }), PRODUCTION_BACKEND_URL);
assert.strictEqual(resolveBackendUrl(undefined, { environmentUrl: legacyUrl }), PRODUCTION_BACKEND_URL);
assert.strictEqual(resolveBackendUrl(legacyRenderUrl, { isPackaged: true }), PRODUCTION_BACKEND_URL);
assert.strictEqual(resolveBackendUrl(`${legacyRenderUrl}/`, { isPackaged: true }), PRODUCTION_BACKEND_URL);
assert.strictEqual(resolveBackendUrl('https://example.com/', { isPackaged: true }), 'https://example.com');

console.log('Backend routing configuration verified');