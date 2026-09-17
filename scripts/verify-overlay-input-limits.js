const fs = require('fs');
const path = require('path');
const vm = require('vm');

const overlayPath = path.join(__dirname, '..', 'public', 'index-stt-only.html');
const overlaySource = fs.readFileSync(overlayPath, 'utf8');
const limitMatch = overlaySource.match(/const MAX_INPUT_BYTES = ([^;]+);/);
const limiterMatch = overlaySource.match(/function limitGLMInput\(message\) \{[\s\S]*?\n        \}(?=\n\n        \/\*\*)/);

if (!limitMatch || !limiterMatch) {
  throw new Error('Overlay input limiter contract is missing');
}

const context = { TextEncoder };
vm.createContext(context);
vm.runInContext(
  `const MAX_INPUT_BYTES = ${limitMatch[1]}; ${limiterMatch[0]}; this.limitGLMInput = limitGLMInput;`,
  context
);

const safeCode = Array.from({ length: 1200 }, (_, index) => `x${index}=1`).join('\n');
const safeResult = context.limitGLMInput(safeCode);
if (safeResult.wasLimited || safeResult.content.split('\n').length !== 1200) {
  throw new Error('A safe 1,200-line input must not be truncated');
}

const oversizedResult = context.limitGLMInput('🙂'.repeat(10_000));
if (!oversizedResult.wasLimited || Buffer.byteLength(oversizedResult.content, 'utf8') > 18 * 1024) {
  throw new Error('Oversized input must stay within the 18 KiB renderer budget');
}
if (oversizedResult.content.includes('\uFFFD')) {
  throw new Error('Input limiting must not split Unicode characters');
}

console.log('Overlay input byte budget and 1,200-line preservation verified');