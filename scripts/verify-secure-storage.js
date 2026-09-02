const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');
const secureStorage = require('../src/services/secureStorage');

app.whenReady().then(() => {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS-backed encryption is unavailable');
  }

  const testDirectory = path.join(app.getPath('temp'), `smartyai-security-${process.pid}`);
  const encryptedPath = path.join(testDirectory, 'encrypted.json');
  const migrationPath = path.join(testDirectory, 'legacy.txt');

  try {
    secureStorage.writeJson(encryptedPath, { secret: 'verification-value' });
    const raw = fs.readFileSync(encryptedPath, 'utf8');
    if (raw.includes('verification-value')) throw new Error('Encrypted file contains plaintext');
    if (secureStorage.readJson(encryptedPath).secret !== 'verification-value') throw new Error('Encrypted round trip failed');

    fs.writeFileSync(migrationPath, 'legacy-value', { mode: 0o600 });
    if (secureStorage.readText(migrationPath) !== 'legacy-value') throw new Error('Legacy migration read failed');
    if (fs.readFileSync(migrationPath, 'utf8').includes('legacy-value')) throw new Error('Legacy file was not encrypted');

    console.log('OS-backed secure storage verified');
  } finally {
    fs.rmSync(testDirectory, { recursive: true, force: true });
    app.quit();
  }
}).catch(error => {
  console.error(error.message);
  app.exit(1);
});