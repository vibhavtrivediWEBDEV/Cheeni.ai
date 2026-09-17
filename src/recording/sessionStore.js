const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class SessionStore {
  constructor(rootDirectory, options = {}) {
    this.rootDirectory = rootDirectory;
    this.fs = options.fs || fs;
  }

  create(metadata = {}) {
    const sessionId = metadata.sessionId || `${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID()}`;
    const directory = path.join(this.rootDirectory, sessionId);
    for (const relative of ['recording', 'audio/microphone', 'audio/system', 'transcript', 'ai', 'temp']) {
      this.fs.mkdirSync(path.join(directory, relative), { recursive: true, mode: 0o700 });
    }
    const manifest = {
      version: 1,
      sessionId,
      state: 'STARTING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      checkpoints: 0,
      segments: { microphone: 0, system: 0, video: 0 },
      ...metadata
    };
    this.writeManifest(directory, manifest);
    return { sessionId, directory, manifest };
  }

  checkpoint(session, patch = {}) {
    session.manifest = {
      ...session.manifest,
      ...patch,
      updatedAt: new Date().toISOString(),
      checkpoints: session.manifest.checkpoints + 1
    };
    this.writeManifest(session.directory, session.manifest);
    return session.manifest;
  }

  appendEvent(session, relativePath, event) {
    const destination = path.join(session.directory, relativePath);
    this.fs.appendFileSync(destination, `${JSON.stringify(event)}\n`, { encoding: 'utf8', mode: 0o600 });
  }

  writeVideoSegment(session, sequence, data, extension = 'webm') {
    const safeExtension = extension === 'mp4' ? 'mp4' : 'webm';
    const destination = path.join(session.directory, 'recording', `segment-${pad(sequence)}.${safeExtension}`);
    const temporary = `${destination}.tmp`;
    this.fs.writeFileSync(temporary, data, { mode: 0o600 });
    this.fs.renameSync(temporary, destination);
    return destination;
  }

  listIncomplete() {
    if (!this.fs.existsSync(this.rootDirectory)) return [];
    return this.fs.readdirSync(this.rootDirectory, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .flatMap(entry => {
        const manifestPath = path.join(this.rootDirectory, entry.name, 'session.json');
        try {
          const manifest = JSON.parse(this.fs.readFileSync(manifestPath, 'utf8'));
          return ['STARTING', 'RECORDING', 'PAUSED', 'STOPPING'].includes(manifest.state)
            ? [{ ...manifest, directory: path.dirname(manifestPath) }]
            : [];
        } catch {
          return [];
        }
      });
  }

  markRecovered(sessionId) {
    const directory = path.join(this.rootDirectory, path.basename(sessionId));
    const manifest = JSON.parse(this.fs.readFileSync(path.join(directory, 'session.json'), 'utf8'));
    const session = { sessionId, directory, manifest };
    return this.checkpoint(session, { state: 'RECOVERED', recoveredAt: new Date().toISOString() });
  }

  writeManifest(directory, manifest) {
    const destination = path.join(directory, 'session.json');
    const temporary = `${destination}.tmp`;
    this.fs.writeFileSync(temporary, JSON.stringify(manifest, null, 2), { encoding: 'utf8', mode: 0o600 });
    this.fs.renameSync(temporary, destination);
  }
}

class WavChunkWriter {
  constructor(directory, options = {}) {
    this.directory = directory;
    this.sampleRate = options.sampleRate;
    this.channels = options.channels || 1;
    this.chunkDurationMs = options.chunkDurationMs || 30_000;
    this.sequence = 0;
    this.fd = null;
    this.dataBytes = 0;
    this.segments = [];
  }

  write(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) return;
    if (!this.fd) this.openSegment();
    fs.writeSync(this.fd, buffer);
    this.dataBytes += buffer.length;
    this.updateHeader();
    const durationMs = this.dataBytes / (this.sampleRate * this.channels * 2) * 1000;
    if (durationMs >= this.chunkDurationMs) this.closeSegment();
  }

  close() {
    this.closeSegment();
    return this.segments.slice();
  }

  openSegment() {
    this.sequence += 1;
    this.dataBytes = 0;
    const filePath = path.join(this.directory, `segment-${pad(this.sequence)}.wav`);
    this.fd = fs.openSync(filePath, 'w', 0o600);
    fs.writeSync(this.fd, createWavHeader(0, this.sampleRate, this.channels));
    this.segments.push(filePath);
  }

  updateHeader() {
    fs.writeSync(this.fd, createWavHeader(this.dataBytes, this.sampleRate, this.channels), 0, 44, 0);
  }

  closeSegment() {
    if (!this.fd) return;
    this.updateHeader();
    fs.fsyncSync(this.fd);
    fs.closeSync(this.fd);
    this.fd = null;
    this.dataBytes = 0;
  }
}

function createWavHeader(dataBytes, sampleRate, channels) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  return header;
}

function pad(value) {
  return String(value).padStart(6, '0');
}

module.exports = { SessionStore, WavChunkWriter, createWavHeader };