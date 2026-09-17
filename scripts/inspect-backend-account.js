const path = require('path');
const axios = require('axios');
const { app } = require('electron');
const { resolveBackendUrl } = require('../src/config/backend');

app.setName('smartyai');
app.setPath('userData', path.join(app.getPath('appData'), 'smartyai'));

app.whenReady().then(async () => {
  const secureStorage = require('../src/services/secureStorage');
  const configPath = path.join(app.getPath('userData'), 'backend.json');
  if (!secureStorage.exists(configPath)) throw new Error('Desktop backend configuration was not found');

  const configuration = secureStorage.readJson(configPath);
  const backendUrl = resolveBackendUrl(configuration?.url, { isPackaged: true });
  const apiKey = configuration?.apiKey || configuration?.token;
  if (!apiKey) throw new Error('Desktop backend API key was not found');

  const response = await axios.get(`${backendUrl}/api/auth/me`, {
    headers: { 'x-api-key': apiKey },
    timeout: 10_000
  });
  const user = response.data?.user || {};
  console.log(JSON.stringify({
    email: user.email,
    plan: user.plan,
    creditsUsed: user.creditsUsed,
    creditsRemaining: user.creditsRemaining,
    dailyCreditLimit: user.dailyCreditLimit
  }));
  app.exit(0);
}).catch(error => {
  console.error(error.response?.data?.error?.message || error.message);
  app.exit(1);
});