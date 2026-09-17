const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const VERSION = 'b4938';
const ARCHIVE_SHA256 = 'c2a4b60edb11f7e11a9191ffb50929535527d4d91c9903dbe3e554583bbbc63d';
const ARCHIVE_URL = `https://github.com/ggml-org/whisper.cpp/releases/download/${VERSION}/whisper-bin-x64.zip`;
const root = path.resolve(__dirname, '..');
const outputDirectory = path.join(root, 'native-whisper-win');

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(entryPath) : [entryPath];
  });
}

function download(url, destination, redirects = 0) {
  return new Promise((resolve, reject) => {
    https.get(url, response => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && redirects < 5) {
        response.resume();
        download(response.headers.location, destination, redirects + 1).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) {
        reject(new Error(`Whisper runtime download failed with HTTP ${response.statusCode}`));
        response.resume();
        return;
      }
      const output = fs.createWriteStream(destination);
      response.pipe(output);
      output.on('finish', () => output.close(resolve));
      output.on('error', reject);
    }).on('error', reject);
  });
}

async function main() {
  const executable = path.join(outputDirectory, 'whisper-cli.exe');
  if (fs.existsSync(executable)) {
    console.log('Windows whisper.cpp runtime is ready');
    return;
  }

  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'smartyai-whisper-win-'));
  const archivePath = path.join(temporaryDirectory, 'whisper-bin-x64.zip');
  const extractDirectory = path.join(temporaryDirectory, 'runtime');
  try {
    await download(ARCHIVE_URL, archivePath);
    const digest = crypto.createHash('sha256').update(fs.readFileSync(archivePath)).digest('hex');
    if (digest !== ARCHIVE_SHA256) throw new Error(`Unexpected Whisper runtime checksum: ${digest}`);
    fs.mkdirSync(extractDirectory);
    const extraction = process.platform === 'win32'
      ? spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Expand-Archive', '-LiteralPath', archivePath, '-DestinationPath', extractDirectory], { stdio: 'inherit' })
      : spawnSync('unzip', ['-q', archivePath, '-d', extractDirectory], { stdio: 'inherit' });
    if (extraction.error || extraction.status !== 0) throw extraction.error || new Error('Could not extract Windows Whisper runtime');

    const runtimeFiles = walk(extractDirectory).filter(file => {
      const name = path.basename(file).toLowerCase();
      return name === 'whisper-cli.exe' || name.endsWith('.dll');
    });
    if (!runtimeFiles.some(file => path.basename(file).toLowerCase() === 'whisper-cli.exe')) {
      throw new Error('Downloaded archive does not contain whisper-cli.exe');
    }
    fs.mkdirSync(outputDirectory, { recursive: true });
    for (const file of runtimeFiles) fs.copyFileSync(file, path.join(outputDirectory, path.basename(file)));
    fs.writeFileSync(path.join(outputDirectory, 'VERSION'), `${VERSION}\n${ARCHIVE_SHA256}\n`);
    console.log(`Prepared Windows whisper.cpp runtime ${VERSION}`);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});