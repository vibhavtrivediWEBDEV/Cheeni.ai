const fs = require('fs');
const path = require('path');
const { safeStorage } = require('electron');

const HEADER = 'SMARTYAI_ENCRYPTED_V1\n';

function assertEncryptionAvailable() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS-backed encryption is unavailable for this user session');
  }
}

function writeText(filePath, value) {
  assertEncryptionAvailable();
  const encrypted = safeStorage.encryptString(String(value)).toString('base64');
  const tempPath = `${filePath}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(tempPath, HEADER + encrypted, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, filePath);
}

function readText(filePath) {
  if (!fs.existsSync(filePath)) return null;

  const stored = fs.readFileSync(filePath, 'utf8');
  if (stored.startsWith(HEADER)) {
    assertEncryptionAvailable();
    return safeStorage.decryptString(Buffer.from(stored.slice(HEADER.length), 'base64'));
  }

  writeText(filePath, stored);
  return stored;
}

function writeJson(filePath, value) {
  writeText(filePath, JSON.stringify(value));
}

function readJson(filePath) {
  const value = readText(filePath);
  return value === null ? null : JSON.parse(value);
}

module.exports = {
  exists: fs.existsSync,
  remove: fs.unlinkSync,
  readJson,
  readText,
  writeJson,
  writeText
};