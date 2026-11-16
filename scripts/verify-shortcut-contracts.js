const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const mainSource = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const overlaySource = fs.readFileSync(path.join(root, 'public', 'index-stt-only.html'), 'utf8');
const onboardingSource = fs.readFileSync(path.join(root, 'public', 'onboarding.html'), 'utf8');
const demoSource = fs.readFileSync(path.join(root, 'frontend', 'src', 'components', 'live-overlay-demo.tsx'), 'utf8');

const expectedActions = [
  'screenshot',
  'clipboard-paste',
  'regenerate',
  'microphone',
  'system-audio',
  'toggle-messages',
  'toggle-layout',
  'move-left',
  'move-right',
  'opacity-up',
  'opacity-down',
  'compact',
  'expand',
  'profile',
  'settings',
  'clear',
  'close'
];

const shortcutBlock = mainSource.match(/const MEETING_SHORTCUTS = \{([\s\S]*?)\n\};/);
if (!shortcutBlock) {
  throw new Error('MEETING_SHORTCUTS map is missing');
}

const registeredActions = [...shortcutBlock[1].matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)];
const closeShortcut = registeredActions.find(match => match[2] === 'close');
if (closeShortcut?.[1] !== 'CommandOrControl+Alt+X') {
  throw new Error('Overlay visibility toggle must use CommandOrControl+Alt+X without Shift');
}
const toggleSource = mainSource.match(/function toggleOverlayWindow\(win\) \{[\s\S]*?\n\}\n\nfunction registerMeetingShortcuts/);
if (!toggleSource) throw new Error('Overlay visibility toggle is missing');
const visibilityActions = [];
const toggleWindow = vm.runInNewContext(`${toggleSource[0].replace(/\n\nfunction registerMeetingShortcuts$/, '')}; toggleOverlayWindow`, {
  showOverlayWindow: () => visibilityActions.push('show'),
  hideOverlayWindow: () => visibilityActions.push('hide'),
  stopActiveSystemAudio: () => Promise.resolve()
});
const overlayWindow = {
  isDestroyed: () => false,
  isVisible: () => true,
  isFocused: () => false,
  __smartyManuallyHidden: false
};
toggleWindow(overlayWindow);
if (visibilityActions.pop() !== 'show') throw new Error('Shortcut must bring an unfocused overlay into the current fullscreen Space');
overlayWindow.isFocused = () => true;
toggleWindow(overlayWindow);
if (visibilityActions.pop() !== 'hide') throw new Error('Shortcut must hide a focused overlay');
const clipboardShortcut = registeredActions.find(match => match[2] === 'clipboard-paste');
if (clipboardShortcut?.[1] !== 'CommandOrControl+Alt+P') {
  throw new Error('Clipboard paste must use CommandOrControl+Alt+P without Shift');
}
const layoutShortcut = registeredActions.find(match => match[2] === 'toggle-layout');
if (layoutShortcut?.[1] !== 'CommandOrControl+Alt+T') {
  throw new Error('Toolbar layout toggle must use CommandOrControl+Alt+T');
}
for (const [action, expectedAccelerator] of [
  ['regenerate', 'CommandOrControl+Alt+R'],
  ['microphone', 'CommandOrControl+Alt+M'],
  ['system-audio', 'CommandOrControl+Alt+A'],
  ['move-left', 'CommandOrControl+Alt+Left'],
  ['move-right', 'CommandOrControl+Alt+Right']
]) {
  const shortcut = registeredActions.find(match => match[2] === action);
  if (shortcut?.[1] !== expectedAccelerator) {
    throw new Error(`${action} must use ${expectedAccelerator} without Shift`);
  }
}
for (const [accelerator, action] of registeredActions.map(match => match.slice(1))) {
  if (!accelerator.includes('CommandOrControl+Alt+')) {
    throw new Error(`Global shortcut must include Option/Alt: ${accelerator}`);
  }
  if (!expectedActions.includes(action)) {
    throw new Error(`Unexpected global shortcut action: ${action}`);
  }
}

for (const action of expectedActions) {
  if (!registeredActions.some(match => match[2] === action)) {
    throw new Error(`Global shortcut is missing action: ${action}`);
  }
  if (!overlaySource.includes(`${action}:`) && !overlaySource.includes(`'${action}':`)) {
    throw new Error(`Overlay shortcut dispatcher is missing action: ${action}`);
  }
}

for (const contract of [
  [mainSource, "clipboard.readText('clipboard')", 'main-process system clipboard read'],
  [mainSource, "showOverlayWindow(targetWindow, { focus: false })", 'clipboard shortcut overlay reveal'],
  [overlaySource, 'id="btn-clipboard"', 'clipboard toolbar button'],
  [overlaySource, "sendToGLM(clipboardText, { action: 'chat' })", 'clipboard GLM routing']
]) {
  if (!contract[0].includes(contract[1])) {
    throw new Error(`Missing ${contract[2]}`);
  }
}

for (const removedLabel of [
  'Capture screenshot',
  'Regenerate answer',
  'Toggle microphone',
  'Toggle system audio',
  'Toggle conversation history',
  'Cycle language',
  'Move overlay left',
  'Move overlay right',
  'Increase opacity',
  'Decrease opacity',
  'Show controls only',
  'Show full conversation',
  'Update profile',
  'Open settings',
  'Clear conversation',
  'Hide/show overlay'
]) {
  if (onboardingSource.includes(removedLabel)) {
    throw new Error(`Onboarding shortcut guide must remain removed: ${removedLabel}`);
  }
}

const opacityContracts = [
  [mainSource, 'Math.max(0, Math.min(1, Number(opacity)))', 'main-process opacity clamp'],
  [overlaySource, 'type="range" min="0" max="100"', 'desktop opacity slider'],
  [overlaySource, 'Math.max(0, Math.min(100, Number(percent)))', 'desktop opacity clamp'],
  [demoSource, 'type="range" min="0" max="100"', 'React opacity slider'],
  [demoSource, 'Math.max(0, current - 10)', 'React keyboard opacity floor']
];

for (const contract of [
  'html.vertical-toolbar #control-bar',
  "document.documentElement.classList.toggle('vertical-toolbar')",
  "window.overlayAPI.setWindowSide('top-left')",
  "window.overlayAPI.setWindowMode(mode, layout)",
  "['left', 'right', 'top-left'].includes(side)",
  "side === 'top-left'",
  "layout === 'vertical'",
  '? { width: VERTICAL_TOOLBAR_WIDTH, height: MAX_HEIGHT }',
  ': { width: MAX_WIDTH, height: MIN_HEIGHT }'
]) {
  const source = contract.includes('side)')
    || contract === "side === 'top-left'"
    || contract === "layout === 'vertical'"
    || contract.includes('VERTICAL_TOOLBAR_WIDTH')
    || contract.includes('MAX_WIDTH, height: MIN_HEIGHT')
    ? mainSource
    : overlaySource;
  if (!source.includes(contract)) {
    throw new Error(`Missing toolbar layout contract: ${contract}`);
  }
}

for (const [source, contract, description] of opacityContracts) {
  if (!source.includes(contract)) {
    throw new Error(`Missing ${description}`);
  }
}

if (!demoSource.includes('event.altKey') || !demoSource.includes('event.shiftKey')) {
  throw new Error('React shortcut handler must model Option/Alt and Shift modifiers');
}

for (const contract of [
  'toggleOverlayWindow(targetWindow)',
  "hideOverlayWindow(win)",
  "showOverlayWindow(BrowserWindow.fromWebContents(event.sender), { focus: false })"
]) {
  if (!mainSource.includes(contract)) {
    throw new Error(`Missing overlay visibility contract: ${contract}`);
  }
}

if (!onboardingSource.includes("getElementById('wizard-close').addEventListener('click', () => window.overlayAPI.closeWindow())")) {
  throw new Error('Onboarding close control must hide its window without destroying renderer state');
}

console.log('Shortcut parity and zero-opacity contracts verified');