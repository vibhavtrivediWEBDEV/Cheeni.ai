const path = require('path');
const { app } = require('electron');

const backendUrl = process.env.SMARTYAI_BACKEND_URL;
const apiKey = process.env.SMARTYAI_BACKEND_TOKEN;

if (!backendUrl || !apiKey) {
  console.error('Set SMARTYAI_BACKEND_URL and SMARTYAI_BACKEND_TOKEN before running this utility.');
  process.exit(1);
}

app.setName('smartyai');
app.setPath('userData', path.join(app.getPath('appData'), 'smartyai'));

app.whenReady().then(() => {
  const secureStorage = require('./src/services/secureStorage');
  const configPath = path.join(app.getPath('userData'), 'backend.json');
  secureStorage.writeJson(configPath, {
    url: backendUrl.replace(/\/$/, ''),
    apiKey,
    token: apiKey,
    updatedAt: new Date().toISOString()
  });
  console.log(`Backend configuration saved for ${new URL(backendUrl).origin}`);
  app.exit(0);
}).catch(error => {
  console.error(error.message);
  app.exit(1);
});
