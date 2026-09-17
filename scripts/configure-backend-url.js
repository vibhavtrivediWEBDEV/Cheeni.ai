const path = require('path');
const { app } = require('electron');

const requestedUrl = process.env.SMARTYAI_BACKEND_URL;
if (!requestedUrl) {
  console.error('Set SMARTYAI_BACKEND_URL before running this utility.');
  process.exit(1);
}

app.setName('smartyai');
app.setPath('userData', path.join(app.getPath('appData'), 'smartyai'));

app.whenReady().then(() => {
  const secureStorage = require('../src/services/secureStorage');
  const configPath = path.join(app.getPath('userData'), 'backend.json');
  if (!secureStorage.exists(configPath)) throw new Error('Desktop backend configuration was not found');

  const url = new URL(requestedUrl);
  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(isLocal && url.protocol === 'http:')) {
    throw new Error('Backend URL must use HTTPS unless it is local development');
  }
  if (url.username || url.password || url.search || url.hash) throw new Error('Backend URL contains unsupported components');

  const configuration = secureStorage.readJson(configPath);
  secureStorage.writeJson(configPath, {
    ...configuration,
    url: url.toString().replace(/\/$/, ''),
    updatedAt: new Date().toISOString()
  });
  console.log(`Desktop backend URL updated to ${url.origin}`);
  app.exit(0);
}).catch(error => {
  console.error(error.message);
  app.exit(1);
});