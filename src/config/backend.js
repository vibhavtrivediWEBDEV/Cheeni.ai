const DEVELOPMENT_BACKEND_URL = 'http://localhost:8080';
// bhavishya.site is offline; packaged builds use the backend running on this Mac.
const PRODUCTION_BACKEND_URL = 'http://localhost:8080';
const LEGACY_BACKEND_URLS = new Set([
  'https://2s24z27j-8080.inc1.devtunnels.ms',
  'https://smarty-backend-em4h.onrender.com'
]);

function normalizeBackendUrl(value) {
  const url = String(value || '').replace(/\/$/, '');
  return LEGACY_BACKEND_URLS.has(url) ? PRODUCTION_BACKEND_URL : url;
}

function resolveBackendUrl(value, options = {}) {
  const fallback = options.environmentUrl || (
    options.isPackaged ? PRODUCTION_BACKEND_URL : DEVELOPMENT_BACKEND_URL
  );
  return normalizeBackendUrl(value || fallback);
}

module.exports = {
  DEVELOPMENT_BACKEND_URL,
  PRODUCTION_BACKEND_URL,
  resolveBackendUrl
};