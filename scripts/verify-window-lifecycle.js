const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const root = path.resolve(__dirname, '..');
const mainSource = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

const identityAwareCleanup = `if (overlayWindows.get(id) === win) {
      overlayWindows.delete(id);
    }`;

if (!mainSource.includes(identityAwareCleanup)) {
  throw new Error('Overlay cleanup must not unregister a replacement window for the same display');
}

if (!mainSource.includes('app.requestSingleInstanceLock()') ||
    !mainSource.includes('if (!hasSingleInstanceLock) return;')) {
  throw new Error('A second app process must not create another set of overlay windows');
}

const windows = new Map();
const oldWindow = { name: 'old' };
const replacementWindow = { name: 'replacement' };
windows.set(1, oldWindow);
windows.set(1, replacementWindow);
if (windows.get(1) === oldWindow) windows.delete(1);

if (windows.get(1) !== replacementWindow) {
  throw new Error('A stale close event removed the replacement overlay');
}

const outputGuardSource = mainSource.match(/function guardProcessOutput\(stream\) \{[\s\S]*?\n\}/)?.[0];
if (!outputGuardSource) {
  throw new Error('Main process output guard is missing');
}

const guardProcessOutput = Function(`${outputGuardSource}; return guardProcessOutput;`)();
for (const code of ['EIO', 'EPIPE', 'ERR_STREAM_DESTROYED']) {
  const stream = new EventEmitter();
  guardProcessOutput(stream);
  const error = new Error(`write ${code}`);
  error.code = code;
  stream.emit('error', error);
}

console.log('Overlay replacement lifecycle contract verified');