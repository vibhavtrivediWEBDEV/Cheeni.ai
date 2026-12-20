/**
 * Invisible Overlay - Main Process
 * Production-ready Electron application with one overlay window per display
 * Each screen gets its own independent overlay window with GLM-5 chat integration
 */

const { app, BrowserWindow, screen, ipcMain: rawIpcMain, systemPreferences, desktopCapturer, shell, globalShortcut, session, clipboard } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const FormData = require('form-data');
const axios = require('axios');
const { spawn, spawnSync } = require('child_process');
const { captureDisplay, captureAllDisplays } = require('./src/services/screenshotService');
const secureStorage = require('./src/services/secureStorage');
const { CapabilityManager } = require('./src/services/capabilityManager');
const { createPlatformNode } = require('./src/platform');
const { createAudioProvider } = require('./src/audio');
const { configureSystemAudioCapture, registerSystemAudioIPC, getSystemAudioCapture } = require('./system-audio-capture');
const { SessionStore } = require('./src/recording/sessionStore');
const { RecordingSession } = require('./src/recording/recordingSession');

function guardProcessOutput(stream) {
  if (!stream || typeof stream.on !== 'function') return;

  stream.on('error', (error) => {
    if (error.code === 'EIO' || error.code === 'EPIPE' || error.code === 'ERR_STREAM_DESTROYED') return;
    throw error;
  });
}

guardProcessOutput(process.stdout);
guardProcessOutput(process.stderr);

function getBundledPath(...segments) {
  if (!app.isPackaged) return path.join(__dirname, ...segments);
  const externalPath = path.join(process.resourcesPath, ...segments);
  if (fs.existsSync(externalPath)) return externalPath;
  return path.join(process.resourcesPath, 'app.asar.unpacked', ...segments);
}

function importLegacyUserData() {
  const currentDirectory = app.getPath('userData');
  const appDataDirectory = app.getPath('appData');
  const legacyDirectories = ['cheeni', 'Cheeni'].map(name => path.join(appDataDirectory, name));
  const filenames = ['profile.json', 'job-description.txt', 'settings.json'];

  for (const legacyDirectory of legacyDirectories) {
    if (legacyDirectory === currentDirectory || !fs.existsSync(legacyDirectory)) continue;
    for (const filename of filenames) {
      const source = path.join(legacyDirectory, filename);
      const destination = path.join(currentDirectory, filename);
      if (fs.existsSync(source) && !fs.existsSync(destination)) {
        fs.mkdirSync(currentDirectory, { recursive: true });
        fs.copyFileSync(source, destination);
      }
    }
  }
}

// Load environment variables from .env file
// In production, .env is in resources folder (outside ASAR)
const envPath = app.isPackaged 
  ? path.join(process.resourcesPath, '.env')
  : path.join(__dirname, '.env');

console.log('📁 Loading .env from:', envPath);

// Manually parse .env file (dotenv doesn't work well with ASAR)
try {
  if (fs.existsSync(envPath)) {
    const envFile = fs.readFileSync(envPath, 'utf8');
    envFile.split('\n').forEach(line => {
      const trimmed = line.trim();
      // Skip comments and empty lines
      if (!trimmed || trimmed.startsWith('#')) return;
      
      const [key, ...valueParts] = trimmed.split('=');
      const value = valueParts.join('=').trim();
      
      if (key && value) {
        process.env[key.trim()] = value;
        console.log(`✅ Loaded env var: ${key.trim()}`);
      }
    });
    console.log('✅ .env file loaded successfully');
  } else {
    console.error('❌ .env file not found at:', envPath);
  }
} catch (error) {
  console.error('❌ Error loading .env:', error.message);
}

const { chatWithGLM, chatWithGLMStream, getApprovedLibraryAnswer } = require('./chat-service');

// Window size constraints for auto-resize
const MIN_WIDTH = 600;  // Wider compact strip
const MIN_HEIGHT = 58;
const VERTICAL_TOOLBAR_WIDTH = 60;
const MAX_WIDTH = 920;  // Comfortable expanded workspace
const MAX_HEIGHT = 760;
const MAX_CHAT_MESSAGE_BYTES = 20 * 1024;
const MAX_PROFILE_BYTES = 5 * 1024 * 1024;
const MAX_RESUME_BYTES = 10 * 1024 * 1024;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_BACKEND_TOKEN_BYTES = 16 * 1024;
const MAX_CONVERSATION_BYTES = 128 * 1024;
const MAX_CONVERSATION_MESSAGES = 40;
const SUPPORTED_LANGUAGES = new Set(['en', 'hi', 'hinglish', 'pt', 'es', 'zh']);
const BACKEND_HEADERS = { 'X-Tunnel-Skip-Anti-Phishing-Page': 'true' };
const { resolveBackendUrl } = require('./src/config/backend');

function getDefaultBackendUrl() {
  return resolveBackendUrl(undefined, {
    environmentUrl: process.env.SMARTYAI_BACKEND_URL,
    isPackaged: app.isPackaged
  });
}

function getConfiguredBackendUrl(value) {
  return resolveBackendUrl(value, {
    environmentUrl: process.env.SMARTYAI_BACKEND_URL,
    isPackaged: app.isPackaged
  });
}

function getBackendErrorMessage(error, fallback) {
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
    return 'Backend did not respond. Check the backend URL and make sure the server is running.';
  }
  return error?.response?.data?.error?.message || error?.message || fallback;
}

function byteLength(value) {
  return Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value ?? null));
}

function requireString(value, label, maxBytes) {
  if (typeof value !== 'string' || !value.trim() || byteLength(value) > maxBytes) {
    throw new Error(`Invalid ${label}`);
  }
  return value;
}

function safeFilename(value) {
  const filename = requireString(value, 'filename', 255);
  if (path.basename(filename) !== filename || /[\0/\\]/.test(filename)) {
    throw new Error('Invalid filename');
  }
  return filename;
}

function normalizeBackendUrl(value) {
  const rawUrl = requireString(value, 'backend URL', 2048);
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new Error('Invalid backend URL');
  }
  const localDevelopment = parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1';
  if (parsedUrl.protocol !== 'https:' && !(localDevelopment && parsedUrl.protocol === 'http:')) {
    throw new Error('Backend URL must use HTTPS');
  }
  if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) {
    throw new Error('Backend URL must not contain credentials, query parameters, or fragments');
  }
  return parsedUrl.toString().replace(/\/$/, '');
}

function getBackendConnection() {
  const configPath = path.join(app.getPath('userData'), 'backend.json');
  const configuration = secureStorage.exists(configPath) ? secureStorage.readJson(configPath) : {};
  const url = getConfiguredBackendUrl(configuration?.url);
  const apiKey = configuration?.apiKey || configuration?.token || process.env.SMARTYAI_BACKEND_TOKEN;
  if (!url || !apiKey) return null;
  return {
    root: normalizeBackendUrl(url).replace(/\/v1$/, ''),
    apiKey: requireString(apiKey, 'API key', MAX_BACKEND_TOKEN_BYTES)
  };
}

async function syncProfileContext(endpoint, payload) {
  const connection = getBackendConnection();
  if (!connection) return { status: 'not-configured' };
  try {
    const response = await axios.put(`${connection.root}${endpoint}`, payload, {
      headers: { ...BACKEND_HEADERS, 'x-api-key': connection.apiKey },
      timeout: 15_000,
      maxContentLength: MAX_PROFILE_BYTES,
      maxBodyLength: MAX_PROFILE_BYTES
    });
    return { status: 'synced', syncedAt: response.data?.context?.updatedAt || new Date().toISOString() };
  } catch (error) {
    const message = getBackendErrorMessage(error, 'Profile context sync failed');
    console.error('Profile context sync failed:', message);
    return { status: 'error', error: message };
  }
}

async function syncStoredProfileContext() {
  const userDataPath = app.getPath('userData');
  const profilePath = path.join(userDataPath, 'profile.json');
  const jobDescriptionPath = path.join(userDataPath, 'job-description.txt');
  const results = {};

  if (secureStorage.exists(profilePath)) {
    results.resume = await syncProfileContext('/api/profile/resume', {
      data: secureStorage.readJson(profilePath),
      source: 'desktop-resume-extraction'
    });
  }
  if (secureStorage.exists(jobDescriptionPath)) {
    results.jobDescription = await syncProfileContext('/api/profile/job-description', {
      jobDescription: secureStorage.readText(jobDescriptionPath)
    });
  }
  return results;
}

const MEETING_SHORTCUTS = {
  'CommandOrControl+Alt+S': 'screenshot',
  'CommandOrControl+Alt+P': 'clipboard-paste',
  'CommandOrControl+Alt+R': 'regenerate',
  'CommandOrControl+Alt+M': 'microphone',
  'CommandOrControl+Alt+A': 'system-audio',
  'CommandOrControl+Alt+Shift+H': 'toggle-messages',
  'CommandOrControl+Alt+T': 'toggle-layout',
  'CommandOrControl+Alt+Left': 'move-left',
  'CommandOrControl+Alt+Right': 'move-right',
  'CommandOrControl+Alt+Shift+Up': 'opacity-up',
  'CommandOrControl+Alt+Shift+Down': 'opacity-down',
  'CommandOrControl+Alt+-': 'compact',
  'CommandOrControl+Alt+=': 'expand',
  'CommandOrControl+Alt+Shift+P': 'profile',
  'CommandOrControl+Alt+Shift+K': 'settings',
  'CommandOrControl+Alt+Shift+Backspace': 'clear',
  'CommandOrControl+Alt+X': 'close'
};

const pythonExecutableCache = new Map();

function getPythonExecutable(requiredModules = []) {
  const cacheKey = requiredModules.join(',');
  if (pythonExecutableCache.has(cacheKey)) return pythonExecutableCache.get(cacheKey);

  const executableName = process.platform === 'win32' ? 'python.exe' : 'python3';
  const candidates = [
    process.env.SMARTYAI_PYTHON_PATH,
    path.join(process.resourcesPath, 'python', executableName),
    path.join(__dirname, '.venv', process.platform === 'win32' ? 'Scripts' : 'bin', executableName),
    process.platform === 'darwin' ? '/usr/bin/python3' : null,
    ...(process.env.PATH || '').split(path.delimiter).map(directory => path.join(directory, executableName))
  ];
  const executable = candidates.filter(Boolean).find(candidate => {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      if (requiredModules.length === 0) return true;

      const importCheck = requiredModules.map(moduleName => `import ${moduleName}`).join(';');
      const result = spawnSync(candidate, ['-c', importCheck], {
        stdio: 'ignore',
        timeout: 5000
      });
      return !result.error && result.status === 0;
    } catch {
      return false;
    }
  });

  pythonExecutableCache.set(cacheKey, executable || null);
  return executable || null;
}

function transcribeWithWhisper(tempFile, language, options = {}) {
  return new Promise((resolve, reject) => {
    const executable = process.platform === 'win32'
      ? getBundledPath('native-whisper-win', 'whisper-cli.exe')
      : getBundledPath('native-whisper', 'whisper-cli');
    const model = getBundledPath('native-whisper', 'ggml-tiny.bin');
    const outputPrefix = `${tempFile}-transcript`;
    const whisperLanguage = language === 'hinglish' ? 'auto' : language;
    const whisperProcess = spawn(executable, [
      '--model', model,
      '--file', tempFile,
      '--language', whisperLanguage,
      '--output-txt',
      '--output-file', outputPrefix,
      '--no-prints',
      '--no-timestamps'
    ]);
    let errorOutput = '';
    let settled = false;
    let aborted = false;
    const transcriptPath = `${outputPrefix}.txt`;
    const finish = callback => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', abort);
      try {
        callback();
      } finally {
        fs.rmSync(transcriptPath, { force: true });
      }
    };
    const abort = () => {
      aborted = true;
      whisperProcess.kill('SIGTERM');
    };
    whisperProcess.stderr.on('data', data => { errorOutput += data.toString(); });
    whisperProcess.on('error', error => finish(() => reject(error)));
    whisperProcess.on('close', code => {
      finish(() => {
        try {
          if (aborted) {
            const error = new Error('Whisper transcription aborted');
            error.name = 'AbortError';
            throw error;
          }
          if (code !== 0) throw new Error(errorOutput.trim() || `Whisper exited with code ${code}`);
          const text = fs.readFileSync(transcriptPath, 'utf8').trim();
          if (!text) throw new Error('No speech detected in the captured audio');
          resolve({ success: true, text });
        } catch (error) {
          reject(error);
        }
      });
    });
    options.signal?.addEventListener('abort', abort, { once: true });
    if (options.signal?.aborted) abort();
  });
}

function rawPcm48kToWav16k(buffer) {
  const outputSampleCount = Math.floor(buffer.length / 6);
  const pcm = Buffer.alloc(outputSampleCount * 2);
  for (let outputIndex = 0; outputIndex < outputSampleCount; outputIndex++) {
    const inputOffset = outputIndex * 6;
    const averaged = Math.round((
      buffer.readInt16LE(inputOffset) +
      buffer.readInt16LE(inputOffset + 2) +
      buffer.readInt16LE(inputOffset + 4)
    ) / 3);
    pcm.writeInt16LE(averaged, outputIndex * 2);
  }

  const wav = Buffer.alloc(44 + pcm.length);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + pcm.length, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(pcm.length, 40);
  pcm.copy(wav, 44);
  return wav;
}

/**
 * CRITICAL: Hide from Dock to make overlay visible on fullscreen Spaces
 * Without this, macOS won't allow regular Dock apps to render over exclusive fullscreen Spaces
 */
if (process.platform === 'darwin') {
  app.dock.hide();
}

// skipTransformProcessType: without it, every setVisibleOnAllWorkspaces call
// turns SmartyAI back into a regular foreground (Dock) app for a moment. macOS
// does not let regular apps draw over another app's full-screen Space, so the
// overlay disappeared whenever Chrome/Zoom/etc. went full screen.
const FULLSCREEN_SPACE_OPTIONS = { visibleOnFullScreen: true, skipTransformProcessType: true };

// Store all overlay windows (one per display)
const overlayWindows = new Map(); // Map<displayId, BrowserWindow>
const focusIntervals = new Map(); // Map<displayId, intervalId>
const activeGlmStreams = new Map(); // Map<requestId, { controller, sender }>
let systemAudioStopPromise = null;
let capabilityManager = null;
let platformNode = null;
let recordingStore = null;
let recordingSession = null;

function broadcastRecordingEvent(type, payload) {
  overlayWindows.forEach(win => {
    if (!win.isDestroyed()) win.webContents.send('recording:event', { type, payload });
  });
}

function loadRecordingProfileContext() {
  const userDataPath = app.getPath('userData');
  const profilePath = path.join(userDataPath, 'profile.json');
  const jobDescriptionPath = path.join(userDataPath, 'job-description.txt');
  return {
    resume: secureStorage.exists(profilePath) ? secureStorage.readJson(profilePath) : null,
    jobDescription: secureStorage.exists(jobDescriptionPath) ? secureStorage.readText(jobDescriptionPath) : null
  };
}

function buildCoachingRequest(context) {
  const bounded = value => JSON.stringify(value ?? null).slice(0, 12_000);
  return [
    'Provide concise interview coaching grounded only in the candidate context below.',
    'Return key points to cover and one short caution against unsupported claims.',
    `RESUME/PROFILE: ${bounded(context.resume)}`,
    `JOB DESCRIPTION: ${bounded(context.jobDescription)}`,
    `RECENT INTERVIEW TURNS: ${bounded(context.recentTurns)}`,
    `CURRENT INTERVIEWER QUESTION: ${bounded(context.currentInterviewerTurn?.text)}`,
    `OPTIONAL SCREEN CONTEXT: ${bounded(context.visualContext)}`
  ].join('\n\n');
}

function captureScreenshotText(displayId) {
  return new Promise((resolve) => {
    const tempImagePath = path.join(os.tmpdir(), `smartyai-ocr-${Date.now()}-${process.pid}.png`);
    captureDisplay(displayId).then(imageData => {
      const separatorIndex = imageData.indexOf(',');
      if (separatorIndex < 0) throw new Error('Screenshot data is invalid');
      fs.writeFileSync(tempImagePath, Buffer.from(imageData.slice(separatorIndex + 1), 'base64'));

      const helperPath = getBundledPath('native-ocr', process.platform === 'win32' ? 'windows_ocr.ps1' : 'vision_ocr');
      const command = process.platform === 'win32' ? 'powershell.exe' : helperPath;
      const args = process.platform === 'win32'
        ? ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', helperPath, '-ImagePath', tempImagePath]
        : [tempImagePath];
      const ocrProcess = spawn(command, args, { windowsHide: true });
      let output = '';
      let errorOutput = '';

      ocrProcess.stdout.on('data', data => { output += data.toString(); });
      ocrProcess.stderr.on('data', data => { errorOutput += data.toString(); });
      ocrProcess.on('error', error => {
        fs.rmSync(tempImagePath, { force: true });
        resolve({ success: false, error: `Failed to start screenshot OCR: ${error.message}` });
      });
      ocrProcess.on('close', code => {
        fs.rmSync(tempImagePath, { force: true });
        try {
          const result = JSON.parse(output);
          resolve(code !== 0 && result.success !== false
            ? { success: false, error: errorOutput || `Screenshot OCR exited with code ${code}` }
            : result);
        } catch {
          resolve({ success: false, error: errorOutput || output || `Screenshot OCR exited with code ${code}` });
        }
      });
    }).catch(error => {
      fs.rmSync(tempImagePath, { force: true });
      resolve({ success: false, error: error.message });
    });
  });
}

function createRecordingSession() {
  const sessionInstance = new RecordingSession({
    store: recordingStore,
    transcribe: transcribeWithWhisper,
    getVisualContext: async displayId => {
      if (!['darwin', 'win32'].includes(process.platform)) return null;
      const result = await captureScreenshotText(displayId || screen.getPrimaryDisplay().id);
      if (!result.success) throw new Error(result.error || 'Screen OCR failed');
      return result.text || null;
    },
    generateCoaching: async (context, signal, markTiming) => {
      markTiming('aiRequestStart');
      let receivedFirstToken = false;
      const response = await chatWithGLMStream(
        buildCoachingRequest(context),
        () => {
          if (!receivedFirstToken) {
            receivedFirstToken = true;
            markTiming('aiFirstToken');
          }
        },
        [],
        recordingSession?.language || 'en',
        signal,
        'system-audio'
      );
      markTiming('aiComplete');
      return response;
    }
  });
  for (const eventName of ['state', 'turn-state', 'partial-transcript', 'transcript', 'coaching', 'timing', 'processing-error']) {
    sessionInstance.on(eventName, payload => broadcastRecordingEvent(eventName, payload));
  }
  return sessionInstance;
}

async function requestMicrophoneAccess() {
  const status = systemPreferences.getMediaAccessStatus('microphone');
  if (process.platform !== 'darwin') {
    const granted = status !== 'denied' && status !== 'restricted';
    return {
      granted,
      status,
      platformManaged: true,
      error: granted ? null : 'Enable microphone access in your operating system privacy settings'
    };
  }
  if (status === 'granted') return { granted: true };
  const granted = await systemPreferences.askForMediaAccess('microphone');
  return { granted };
}

async function requestScreenCaptureAccess() {
  if (process.platform === 'win32') {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        fetchWindowIcons: false,
        thumbnailSize: { width: 8, height: 8 }
      });
      if (!sources.length) return { granted: false, status: 'no-source' };
      const thumbnail = sources[0].thumbnail;
      const imageSize = thumbnail.isEmpty() ? 0 : thumbnail.toPNG().length;
      return { granted: imageSize > 0, status: imageSize > 0 ? 'granted' : 'empty', imageSize };
    } catch (error) {
      return {
        granted: false,
        status: error.name === 'NotAllowedError' ? 'denied' : 'error',
        error: error.message
      };
    }
  }
  if (process.platform !== 'darwin') return { granted: false, status: 'unsupported' };
  let status = systemPreferences.getMediaAccessStatus('screen');
  if (status !== 'granted') {
    try {
      await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } });
    } catch (error) {
      console.warn('Screen capture permission request failed:', error.message);
    }
    status = systemPreferences.getMediaAccessStatus('screen');
    if (status !== 'granted') {
      await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
    }
  }
  return { granted: status === 'granted', status };
}

function setupCapabilityManager() {
  capabilityManager = new CapabilityManager(path.join(app.getPath('userData'), 'capabilities.enc'));
  platformNode = createPlatformNode({ shell, captureDisplay, desktopCapturer });
  configureSystemAudioCapture(createAudioProvider(process.platform, {
    selectSource: process.platform === 'win32' ? () => platformNode.getSystemAudioSource() : undefined
  }));
  capabilityManager.register('microphone.capture', async () => {
    const result = await requestMicrophoneAccess();
    if (!result.granted) throw new Error(result.error || 'Microphone permission was not granted');
    return result;
  });
  capabilityManager.register('screen.capture', async () => {
    const result = await requestScreenCaptureAccess();
    if (!result.granted) throw new Error('Screen Recording permission was not granted');
    return result;
  });
  capabilityManager.register('system.audio', async () => {
    const status = getSystemAudioCapture().getStatus();
    if (!status.available) throw new Error(status.reason);
    return status;
  });
  for (const root of ['documents', 'desktop', 'downloads']) {
    capabilityManager.register(`filesystem.search.${root}`, payload => platformNode.search({ ...payload, root }));
    capabilityManager.register(`filesystem.read.${root}`, payload => platformNode.read({ ...payload, root }));
    capabilityManager.register(`filesystem.write.${root}`, payload => platformNode.write({ ...payload, root }));
    capabilityManager.register(`filesystem.move.${root}`, payload => platformNode.move({ ...payload, root }));
    capabilityManager.register(`filesystem.rename.${root}`, payload => platformNode.rename({ ...payload, root }));
    capabilityManager.register(`filesystem.reveal.${root}`, payload => platformNode.openInFileManager({ ...payload, root }));
  }
  capabilityManager.register('screen.capture.image', payload => platformNode.captureScreen(payload));
  capabilityManager.register('application.launch', payload => platformNode.launchApp(payload));
  capabilityManager.register('application.close', payload => platformNode.controlApp('close', payload?.applicationName));
  capabilityManager.register('application.focus', payload => platformNode.controlApp('focus', payload?.applicationName));
  capabilityManager.on('permission-required', operation => {
    overlayWindows.forEach(win => {
      if (!win.isDestroyed()) win.webContents.send('capability-permission-required', operation);
    });
  });
}

function isAllowedRendererUrl(url) {
  const publicRoot = pathToFileURL(path.join(__dirname, 'public') + path.sep).href;
  return typeof url === 'string' && url.startsWith(publicRoot);
}

function isTrustedWebContents(webContents) {
  const win = BrowserWindow.fromWebContents(webContents);
  return Boolean(win && overlayWindows.get(win.__smartyDisplayId) === win && isAllowedRendererUrl(webContents.getURL()));
}

function assertTrustedIpcEvent(event) {
  const frameUrl = event.senderFrame?.url || event.sender.getURL();
  if (!isTrustedWebContents(event.sender) || !isAllowedRendererUrl(frameUrl)) {
    throw new Error('Blocked IPC request from an untrusted renderer');
  }
}

const ipcMain = {
  handle(channel, listener) {
    rawIpcMain.handle(channel, (event, ...args) => {
      assertTrustedIpcEvent(event);
      return listener(event, ...args);
    });
  },
  on(channel, listener) {
    rawIpcMain.on(channel, (event, ...args) => {
      try {
        assertTrustedIpcEvent(event);
        listener(event, ...args);
      } catch (error) {
        console.error(`Blocked ${channel}:`, error.message);
      }
    });
  }
};

function stopActiveSystemAudio(reason) {
  if (systemAudioStopPromise) return systemAudioStopPromise;

  console.log(`🛑 System audio cleanup: ${reason}`);
  systemAudioStopPromise = Promise.resolve(getSystemAudioCapture().stopCapture())
    .catch((error) => {
      console.error('❌ System audio cleanup failed:', error);
      return { success: false, error: error.message };
    })
    .finally(() => {
      systemAudioStopPromise = null;
    });

  return systemAudioStopPromise;
}

const CAPTURE_PROTECTION_SUPPORTED = process.platform === 'darwin' || process.platform === 'win32';

function enforcePrivacyProtection(win) {
  if (win.isDestroyed()) return;

  // Electron maps this to NSWindowSharingNone on macOS and
  // WDA_EXCLUDEFROMCAPTURE on Windows.
  win.setContentProtection(true);
}

/**
 * Creates an overlay window for a specific display
 * @param {Object} display - The display object from screen.getAllDisplays()
 */
function createOverlayWindow(display) {
  const { id, workArea } = display;

  /**
   * Calculate window position (CENTER of the display)
   * Compact Cheeni UI
   */
  const windowWidth = Math.min(MAX_WIDTH, workArea.width);
  const windowHeight = Math.min(MAX_HEIGHT, workArea.height);
  
  // Center the initial workspace within the display's usable area.
  const windowX = Math.round(workArea.x + (workArea.width - windowWidth) / 2);
  const windowY = Math.round(workArea.y + (workArea.height - windowHeight) / 2);

  /**
   * Main BrowserWindow Configuration
   */
  const win = new BrowserWindow({
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    width: windowWidth,
    height: windowHeight,
    x: windowX,
    y: windowY,
    frame: false,            // Frameless window (no title bar)
    transparent: true,       // Transparent background for overlay effect
    alwaysOnTop: true,       // Always stay on top of other windows
    skipTaskbar: true,       // Hide from taskbar
    resizable: true,         // Allow window resizing
    hasShadow: false,        // Disable shadow for cleaner look
    minimizable: false,      // Disable minimize
    maximizable: false,      // Disable maximize
    fullscreenable: false,   // Disable fullscreen
    // REMOVED type: 'panel' - was too aggressive, covered everything
    webPreferences: {
      nodeIntegration: false,        // Security: Disable Node.js integration
      contextIsolation: true,        // Security: Isolate JS contexts
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: [`displayId=${id}`] // Pass display ID to renderer
    }
  });

  win.__smartyDisplayId = id;
  win.__smartyManuallyHidden = false;
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedRendererUrl(url)) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  /**
   * Set the strongest always-on-top level
   * Ensures Cheeni stays above normal applications (browsers, Zoom, Meet, VS Code, etc.)
   */
  win.setAlwaysOnTop(true, 'screen-saver');
  enforcePrivacyProtection(win);

  /**
   * macOS: EXTREME always-on-top for full-screen apps
   */
  if (process.platform === 'darwin') {
    // Set always-on-top with highest level
    win.setAlwaysOnTop(true, 'screen-saver');
    
    // Make visible on all workspaces including full-screen apps.
    win.setVisibleOnAllWorkspaces(true, FULLSCREEN_SPACE_OPTIONS);
    win.setHiddenInMissionControl(true);
    win.excludedFromShownWindowsMenu = true;
    win.setMinimizable(false);
    win.setFullScreenable(false);
    
    // Force window to top on ready
    win.once('ready-to-show', () => {
      enforcePrivacyProtection(win);
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.setVisibleOnAllWorkspaces(true, FULLSCREEN_SPACE_OPTIONS);
      win.show();
      win.focus(); // Force focus to bring to front
      win.moveTop();
    });
  }

  /**
   * Load the appropriate UI based on user configuration
   * Check for onboarding OR resume upload
   */
  checkOnboardingStatus().then(onboarded => {
    // CHECK: Resume exists?
    const profilePath = path.join(app.getPath('userData'), 'profile.json');
    const hasResume = secureStorage.exists(profilePath);
    let backendConfigured = false;
    try {
      backendConfigured = Boolean(getBackendConnection());
    } catch (error) {
      console.error('Error checking backend authentication:', error.message);
    }
    
    console.log('📊 Onboarding status:', onboarded);
    console.log('📄 Resume uploaded:', hasResume);
    console.log('🔐 Backend authenticated:', backendConfigured);
    
    if (onboarded && backendConfigured) {
      // Resume context is optional; completed users should return to the chat.
      win.loadFile(path.join(__dirname, 'public', 'index-stt-only.html'));
    } else if (onboarded) {
      // Existing installs can retain onboarding data without a backend token.
      win.loadFile(path.join(__dirname, 'public', 'onboarding.html'), { query: { step: '5' } });
    } else {
      // Load UNIFIED SINGLE-WINDOW ONBOARDING FLOW
      // Permissions → Resume → Language → Job Description → Chat
      win.loadFile(path.join(__dirname, 'public', 'onboarding.html'));
    }
  });

  /**
   * Instant re-assertion on blur — ALL platforms, not just macOS
   * This ensures overlay snaps back on top immediately when focus changes
   */
  win.on('blur', () => {
    if (win.isDestroyed() || win.__smartyManuallyHidden) return;
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.showInactive(); // Brings to top without stealing focus
    
    // macOS-specific: Also re-assert workspace visibility
    if (process.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, FULLSCREEN_SPACE_OPTIONS);
    }
  });
  
  /**
   * Re-assert when window is shown
   */
  win.on('show', () => {
    if (win.isDestroyed()) return;
    win.__smartyManuallyHidden = false;
    enforcePrivacyProtection(win);
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    
    if (process.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, FULLSCREEN_SPACE_OPTIONS);
    }
  });

  /**
   * Fallback periodic re-assertion (every 250ms)
   * Ensures overlay stays on top of fullscreen apps
   */
  const focusInterval = setInterval(() => {
    if (win.isDestroyed()) {
      clearInterval(focusInterval);
      return;
    }
    if (win.__smartyManuallyHidden) return;
    
    // Re-apply always-on-top
    win.setAlwaysOnTop(true, 'screen-saver');
    win.showInactive();
    
    // macOS-specific: Re-assert workspace visibility
    if (process.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, FULLSCREEN_SPACE_OPTIONS);
    }
  }, 250); // Reduced from 1000ms for faster response

  /**
   * Development mode: Open DevTools for debugging
   */
  // Detached DevTools are a separate, unprotected window and can expose notes.
  // They must be explicitly enabled for local debugging only.
  if (!app.isPackaged && process.env.CHEENI_OPEN_DEVTOOLS === '1') {
    win.webContents.openDevTools({ mode: 'detach' });
  }

  /**
   * Cleanup when window is closed
   */
  win.on('closed', () => {
    clearInterval(focusInterval);
    if (overlayWindows.get(id) === win) {
      overlayWindows.delete(id);
    }
    void stopActiveSystemAudio('overlay window closed');
  });

  /**
   * Store the window in our Map
   */
  overlayWindows.set(id, win);
  
  console.log(`Created overlay window for display ${id} at position (${windowX}, ${windowY})`);
  
  return win;
}

/**
 * Auto-resize window based on content
 * DISABLED: Window size is now fixed
 */
ipcMain.handle('auto-resize', (event, { width, height }) => {
  // DISABLED: Auto-resize removed - window size is fixed
  console.log('Auto-resize disabled - keeping fixed window size');
  return { success: true, disabled: true };
});

ipcMain.handle('set-window-mode', (event, request) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const mode = typeof request === 'string' ? request : request?.mode;
  const layout = typeof request === 'object' && request?.layout === 'vertical'
    ? 'vertical'
    : 'horizontal';
  if (!win || win.isDestroyed() || !['compact', 'expand'].includes(mode)) {
    return { success: false, error: 'Invalid window mode' };
  }

  const current = win.getBounds();
  const { workArea } = screen.getDisplayMatching(current);
  const target = mode === 'compact'
    ? layout === 'vertical'
      ? { width: VERTICAL_TOOLBAR_WIDTH, height: MAX_HEIGHT }
      : { width: MAX_WIDTH, height: MIN_HEIGHT }
    : { width: MAX_WIDTH, height: MAX_HEIGHT };
  const width = Math.min(target.width, workArea.width);
  const height = Math.min(target.height, workArea.height);

  const x = Math.max(workArea.x, Math.min(current.x, workArea.x + workArea.width - width));
  const y = Math.max(workArea.y, Math.min(current.y, workArea.y + workArea.height - height));

  win.setBounds({ x, y, width, height }, true);

  return { success: true, mode, layout, width, height };
});

ipcMain.handle('set-window-side', (event, side) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || !['left', 'right', 'top-left'].includes(side)) {
    return { success: false, error: 'Invalid window side' };
  }

  const current = win.getBounds();
  const { workArea } = screen.getDisplayMatching(current);
  const x = side === 'left' || side === 'top-left'
    ? workArea.x
    : workArea.x + workArea.width - current.width;
  const y = side === 'top-left'
    ? workArea.y
    : Math.max(workArea.y, Math.min(current.y, workArea.y + workArea.height - current.height));

  win.setPosition(x, y, true);
  return { success: true, side, x, y };
});

ipcMain.handle('set-window-opacity', (event, opacity) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const normalizedOpacity = Math.max(0, Math.min(1, Number(opacity)));
  if (!win || win.isDestroyed() || !Number.isFinite(normalizedOpacity)) {
    return { success: false, error: 'Invalid window opacity' };
  }

  win.setOpacity(normalizedOpacity);
  return { success: true, opacity: normalizedOpacity };
});

function showOverlayWindow(win, { focus = true } = {}) {
  if (!win || win.isDestroyed()) return false;
  win.__smartyManuallyHidden = false;
  enforcePrivacyProtection(win);
  win.setAlwaysOnTop(true, 'screen-saver', 1);
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, FULLSCREEN_SPACE_OPTIONS);
  }
  focus ? win.show() : win.showInactive();
  if (focus) win.focus();
  win.moveTop();
  return true;
}

function hideOverlayWindow(win) {
  if (!win || win.isDestroyed()) return false;
  win.__smartyManuallyHidden = true;
  win.hide();
  return true;
}

function toggleOverlayWindow(win) {
  if (!win || win.isDestroyed()) return false;
  if (win.isVisible() && win.isFocused() && !win.__smartyManuallyHidden) {
    void stopActiveSystemAudio('overlay hidden by shortcut');
    return hideOverlayWindow(win);
  }
  return showOverlayWindow(win);
}

function registerMeetingShortcuts() {
  Object.entries(MEETING_SHORTCUTS).forEach(([accelerator, action]) => {
    const registered = globalShortcut.register(accelerator, () => {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      const targetWindow = focusedWindow && [...overlayWindows.values()].includes(focusedWindow)
        ? focusedWindow
        : [...overlayWindows.values()].find(win => !win.isDestroyed());
      if (action === 'close') {
        toggleOverlayWindow(targetWindow);
        return;
      }
      const payload = action === 'clipboard-paste' ? clipboard.readText('clipboard') : undefined;
      if (action === 'clipboard-paste') {
        console.log(`📋 Clipboard shortcut captured ${byteLength(payload)} byte(s)`);
        showOverlayWindow(targetWindow, { focus: false });
      }
      targetWindow?.webContents.send('shortcut-action', action, payload);
    });

    if (registered) {
      console.log(`⌨️ Registered ${accelerator} → ${action}`);
    } else {
      console.error(`❌ Could not register shortcut: ${accelerator}`);
    }
  });
}

/**
 * Create overlay windows for all currently connected displays
 */
function createOverlaysForAllDisplays() {
  const displays = screen.getAllDisplays();
  
  console.log(`Found ${displays.length} display(s)`);
  
  displays.forEach(display => {
    // Only create if not already exists
    if (!overlayWindows.has(display.id)) {
      createOverlayWindow(display);
    }
  });
}

/**
 * Close the overlay window for a specific display
 * @param {number} displayId - The ID of the display
 */
function closeOverlayWindow(displayId) {
  if (overlayWindows.has(displayId)) {
    const win = overlayWindows.get(displayId);
    
    if (!win.isDestroyed()) {
      win.close();
    }
    
    overlayWindows.delete(displayId);
    console.log(`Closed overlay window for display ${displayId}`);
  }
}

/**
 * Close all overlay windows
 */
function closeAllOverlayWindows() {
  overlayWindows.forEach((win, displayId) => {
    if (!win.isDestroyed()) {
      win.close();
    }
  });
  
  overlayWindows.clear();
  console.log('Closed all overlay windows');
}

/**
 * Check if user has completed onboarding
 * @returns {Promise<boolean>} - True if onboarded
 */
async function checkOnboardingStatus() {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'settings.json');
    if (secureStorage.exists(settingsPath)) {
      const settings = secureStorage.readJson(settingsPath);
      return settings.onboarded === true;
    }
    return false;
  } catch (error) {
    console.error('Error checking onboarding:', error.message);
    return false;
  }
}

/**
 * Setup display event handlers
 */
function setupDisplayEventHandlers() {
  /**
   * Handle display added
   */
  screen.on('display-added', (event, newDisplay) => {
    console.log(`Display added: ${newDisplay.id}`);
    createOverlayWindow(newDisplay);
  });

  /**
   * Handle display removed
   */
  screen.on('display-removed', (event, oldDisplay) => {
    console.log(`Display removed: ${oldDisplay.id}`);
    closeOverlayWindow(oldDisplay.id);
  });

  /**
   * Handle display metrics changed (resolution, position, etc.)
   */
  screen.on('display-metrics-changed', (event, display, changedMetrics) => {
    console.log(`Display ${display.id} metrics changed:`, changedMetrics);
    
    // Update the window position if it exists
    if (overlayWindows.has(display.id)) {
      const win = overlayWindows.get(display.id);
      
      if (!win.isDestroyed()) {
        // Recalculate position on the display
        const { bounds } = display;
        const windowWidth = 420;
        const windowHeight = 300;
        const paddingX = 30;
        const paddingY = 80;
        
        const newX = bounds.x + bounds.width - windowWidth - paddingX;
        const newY = bounds.y + paddingY;
        
        // Update window position
        win.setBounds({
          x: newX,
          y: newY,
          width: windowWidth,
          height: windowHeight
        });
        
        // Re-apply always-on-top after position change
        win.setAlwaysOnTop(true, 'screen-saver');
      }
    }
  });
}

/**
 * IPC Handlers for communication with renderer
 */
function setupIPCHandlers() {
  // Register system audio capture IPC handlers
  registerSystemAudioIPC(assertTrustedIpcEvent);

  ipcMain.handle('recording:start', async (event, request) => {
    if (!request || typeof request !== 'object' || request.consentConfirmed !== true) {
      return { success: false, error: 'Recording requires explicit participant consent confirmation' };
    }
    if (recordingSession && recordingSession.state !== 'IDLE') {
      return { success: false, error: 'A recording session is already active', status: recordingSession.status() };
    }
    if (request.language !== undefined && !SUPPORTED_LANGUAGES.has(request.language)) {
      return { success: false, error: 'Invalid recording language' };
    }
    if (process.platform === 'darwin') {
      const screenAccess = await requestScreenCaptureAccess();
      if (!screenAccess.granted) {
        return { success: false, error: 'Screen Recording permission is required for interviewer audio. Enable SmartyAI in System Settings > Privacy & Security > Screen & System Audio Recording, then restart SmartyAI.' };
      }
    }
    const win = BrowserWindow.fromWebContents(event.sender);
    recordingSession = createRecordingSession();
    const status = recordingSession.start({
      language: request.language || 'en',
      displayId: win?.__smartyDisplayId || screen.getPrimaryDisplay().id,
      consentConfirmedAt: new Date().toISOString(),
      microphoneSampleRate: 16_000,
      systemSampleRate: process.platform === 'darwin' ? 48_000 : 16_000,
      profileContext: loadRecordingProfileContext()
    });
    console.info(`[AUDIO] ${JSON.stringify({
      timestamp: new Date().toISOString(),
      sessionId: status.sessionId,
      turnId: null,
      speaker: 'interviewer',
      audioSource: 'system',
      transcript: null,
      eventType: 'systemAudioStreamCreated',
      state: status.state
    })}`);
    let systemAudio = { success: false, error: 'System audio unavailable' };
    try {
      systemAudio = await getSystemAudioCapture().startCapture([], audioBuffer => {
        try {
          if (recordingSession?.state === 'RECORDING') {
            recordingSession.ingestAudio('system', audioBuffer, { sampleRate: 48_000, channels: 1 });
          }
        } catch (error) {
          broadcastRecordingEvent('capture-error', { source: 'system', error: error.message });
        }
      });
      console.info(`[AUDIO] ${JSON.stringify({
        timestamp: new Date().toISOString(),
        sessionId: status.sessionId,
        turnId: null,
        speaker: 'interviewer',
        audioSource: 'system',
        transcript: null,
        eventType: 'systemAudioStreamStarted',
        state: recordingSession?.state,
        success: systemAudio?.success === true
      })}`);
    } catch (error) {
      systemAudio = { success: false, error: error.message };
    }
    return { success: true, status, systemAudio, platform: process.platform };
  });

  ipcMain.on('recording:audio-chunk', (event, source, audioBuffer, metadata = {}) => {
    try {
      if (!recordingSession || recordingSession.state === 'IDLE') return;
      if (!['microphone', 'system'].includes(source)) throw new Error('Invalid recording audio source');
      if (!audioBuffer || byteLength(metadata) > 1024) throw new Error('Invalid recording audio payload');
      recordingSession.ingestAudio(source, Buffer.from(audioBuffer), metadata);
    } catch (error) {
      broadcastRecordingEvent('capture-error', { source, error: error.message });
    }
  });

  ipcMain.handle('recording:video-segment', async (event, videoBuffer, metadata = {}) => {
    try {
      if (!recordingSession || recordingSession.state === 'IDLE') throw new Error('Recording is not active');
      return { success: true, ...recordingSession.ingestVideoSegment(videoBuffer, metadata) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('recording:pause', async () => {
    try {
      return { success: true, status: recordingSession.pause() };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('recording:resume', async () => {
    try {
      return { success: true, status: recordingSession.resume() };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('recording:stop', async () => {
    try {
      if (!recordingSession || recordingSession.state === 'IDLE') throw new Error('Recording is not active');
      const sessionId = recordingSession.session?.sessionId || null;
      await stopActiveSystemAudio('recording stopped');
      console.info(`[AUDIO] ${JSON.stringify({
        timestamp: new Date().toISOString(),
        sessionId,
        turnId: null,
        speaker: 'interviewer',
        audioSource: 'system',
        transcript: null,
        eventType: 'systemAudioStreamEnded',
        state: recordingSession.state
      })}`);
      const status = await recordingSession.stop();
      broadcastRecordingEvent('state', status);
      return { success: true, status };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('recording:status', async () => ({
    success: true,
    status: recordingSession?.status() || { state: 'IDLE', sessionId: null },
    incompleteSessions: recordingStore.listIncomplete(),
    debug: !app.isPackaged
  }));

  ipcMain.handle('recording:recover', async (event, sessionId) => {
    try {
      requireString(sessionId, 'session ID', 200);
      return { success: true, manifest: recordingStore.markRecovered(sessionId) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('capability:request', async (event, capability, payload = null) => {
    return capabilityManager.request({ source: 'desktop', capability, payload });
  });

  ipcMain.handle('capability:resolve', async (event, operationId, decision) => {
    return capabilityManager.resolve(operationId, decision, 'desktop');
  });

  ipcMain.handle('capability:list', async () => capabilityManager.listOperations());
  ipcMain.handle('capability:revoke', async (event, capability) => capabilityManager.revoke(capability));

  ipcMain.handle('get-privacy-status', () => ({
    requested: true,
    supported: CAPTURE_PROTECTION_SUPPORTED,
    platform: process.platform,
    mode: process.platform === 'darwin' ? 'best-effort' :
      CAPTURE_PROTECTION_SUPPORTED ? 'native' : 'unsupported',
    warning: process.platform === 'darwin'
      ? 'Some ScreenCaptureKit-based apps can capture protected windows. Test the meeting app and share a specific window instead of the entire display.'
      : null
  }));
  
  // Get all displays information
  ipcMain.handle('get-displays', () => {
    return screen.getAllDisplays();
  });
  
  // Get current display ID for a window
  ipcMain.handle('get-display-id', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    for (const [displayId, window] of overlayWindows) {
      if (window === win) {
        return displayId;
      }
    }
    return null;
  });

  ipcMain.handle('clipboard:read-text', () => clipboard.readText('clipboard'));
  
  // Close all overlay windows
  ipcMain.handle('close-window', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    await stopActiveSystemAudio('close button clicked');
    hideOverlayWindow(win);
    return { success: true };
  });

  ipcMain.handle('close-all', async () => {
    await stopActiveSystemAudio('close all requested');
    closeAllOverlayWindows();
    return { success: true };
  });

  /**
   * Permission Handlers
   * Manage macOS permissions for microphone, screen, and system audio
   */
  
  // Get macOS version
  ipcMain.handle('get-macos-version', async () => {
    const version = process.getSystemVersion();
    console.log('macOS version:', version);
    return version;
  });
  
  // Request microphone permission
  ipcMain.handle('request-microphone-permission', async () => {
    try {
      return await requestMicrophoneAccess();
    } catch (error) {
      console.error('Microphone permission error:', error);
      return { granted: false, error: error.message };
    }
  });
  
  // Check microphone permission
  ipcMain.handle('check-microphone-permission', async () => {
    const status = systemPreferences.getMediaAccessStatus('microphone');
    const granted = process.platform === 'darwin'
      ? status === 'granted'
      : status !== 'denied' && status !== 'restricted';
    return { granted, status, platformManaged: process.platform !== 'darwin' };
  });
  
  // Check screen recording permission
  ipcMain.handle('check-screen-permission', async () => {
    return requestScreenCaptureAccess();
  });
  
  // Request system audio permission (Core Audio Tap)
  ipcMain.handle('request-system-audio-permission', async () => {
    try {
      const status = getSystemAudioCapture().getStatus();
      return { granted: status.available, ...status, error: status.reason };
    } catch (error) {
      console.error('System audio permission error:', error);
      return { granted: false, error: error.message };
    }
  });
  
  // Check all permissions at once
  ipcMain.handle('check-all-permissions', async () => {
    const micStatus = systemPreferences.getMediaAccessStatus('microphone');
    const screenStatus = systemPreferences.getMediaAccessStatus('screen');
    
    const audioStatus = getSystemAudioCapture().getStatus();
    
    return {
      microphone: process.platform === 'darwin' ? micStatus === 'granted' : micStatus !== 'denied' && micStatus !== 'restricted',
      screen: process.platform === 'darwin' ? screenStatus === 'granted' : true,
      systemAudio: audioStatus.available,
      platformVersion: process.getSystemVersion(),
      systemAudioSupported: audioStatus.available,
      systemAudioProvider: audioStatus.provider,
      systemAudioReason: audioStatus.reason
    };
  });
  
  // Open System Settings for screen recording permission
  ipcMain.on('open-system-settings', () => {
    if (process.platform === 'darwin') {
      shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
    }
  });

  ipcMain.on('open-windows-settings', (event, page) => {
    if (process.platform !== 'win32') return;
    const settingsPages = {
      microphone: 'ms-settings:privacy-microphone',
      language: 'ms-settings:regionlanguage'
    };
    if (settingsPages[page]) shell.openExternal(settingsPages[page]);
  });

  /**
   * GLM-5 Chat Handler
   * Sends user message to GLM-5 and returns AI response
   * BLOCKS if no resume uploaded
   */
  ipcMain.handle('backend:get-config', async () => {
    try {
      const configPath = path.join(app.getPath('userData'), 'backend.json');
      const configuration = secureStorage.exists(configPath) ? secureStorage.readJson(configPath) : null;
      const url = getConfiguredBackendUrl(configuration?.url);
      const hasApiKey = Boolean(configuration?.apiKey || configuration?.token || process.env.SMARTYAI_BACKEND_TOKEN);
      return {
        success: true,
        url,
        hasApiKey,
        configured: Boolean(url && hasApiKey)
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('backend:save-config', async (event, data) => {
    try {
      if (!data || typeof data !== 'object') throw new Error('Invalid backend configuration');
      const configPath = path.join(app.getPath('userData'), 'backend.json');
      const existing = secureStorage.exists(configPath) ? secureStorage.readJson(configPath) : {};
      const url = normalizeBackendUrl(data.url);
      const apiKey = typeof data.apiKey === 'string' && data.apiKey.trim()
        ? data.apiKey.trim()
        : (typeof data.token === 'string' && data.token.trim() ? data.token.trim() : (existing?.apiKey || existing?.token));
      requireString(apiKey, 'API key', MAX_BACKEND_TOKEN_BYTES);
      const backendRoot = url.replace(/\/$/, '').replace(/\/v1$/, '');
      const validation = await axios.get(`${backendRoot}/api/auth/me`, {
        headers: { ...BACKEND_HEADERS, 'x-api-key': apiKey },
        timeout: 10000
      });
      secureStorage.writeJson(configPath, { url, apiKey, token: apiKey, updatedAt: new Date().toISOString() });
      const contextSync = await syncStoredProfileContext();
      return { success: true, url, user: validation.data?.user, configured: true, contextSync };
    } catch (error) {
      console.error('Backend configuration error:', error.message);
      return { success: false, error: getBackendErrorMessage(error, 'Backend configuration failed') };
    }
  });

  ipcMain.handle('backend:auth', async (event, data) => {
    try {
      if (!data || typeof data !== 'object') throw new Error('Invalid authentication request');
      const url = normalizeBackendUrl(data.url);
      const mode = data.mode === 'register' ? 'register' : 'login';
      const payload = mode === 'register'
        ? { name: data.name, email: data.email, password: data.password }
        : { email: data.email, password: data.password };
      const backendRoot = url.replace(/\/$/, '').replace(/\/v1$/, '');
      const result = await axios.post(`${backendRoot}/api/auth/${mode}`, payload, {
        headers: BACKEND_HEADERS,
        timeout: 10000
      });
      const apiKey = requireString(result.data?.apiKey, 'API key', MAX_BACKEND_TOKEN_BYTES);
      const configPath = path.join(app.getPath('userData'), 'backend.json');
      secureStorage.writeJson(configPath, {
        url,
        apiKey,
        token: apiKey,
        email: String(data.email).trim().toLowerCase(),
        updatedAt: new Date().toISOString()
      });
      const contextSync = await syncStoredProfileContext();
      return {
        success: true,
        url,
        apiKey,
        user: result.data.user,
        configured: true,
        contextSync
      };
    } catch (error) {
      return {
        success: false,
        error: getBackendErrorMessage(error, 'Authentication failed')
      };
    }
  });

  ipcMain.handle('glm-chat', async (event, data) => {
    try {
      if (!data || typeof data !== 'object') throw new Error('Invalid chat request');
      const { message, conversationHistory, language, action = 'chat' } = data;
      requireString(message, 'message', MAX_CHAT_MESSAGE_BYTES);
      if (!Array.isArray(conversationHistory) || conversationHistory.length > 100 || byteLength(conversationHistory) > 512 * 1024) {
        throw new Error('Invalid conversation history');
      }
      if (language !== undefined && !SUPPORTED_LANGUAGES.has(language)) throw new Error('Invalid language');
      if (!['chat', 'screenshot', 'microphone', 'system-audio'].includes(action)) throw new Error('Invalid credit action');
      
      const response = await chatWithGLM(message, conversationHistory, language, action);
      return { success: true, response };
    } catch (error) {
      console.error('❌ GLM-5 chat error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('library:match-answer', async (event, question) => {
    try {
      requireString(question, 'question', MAX_CHAT_MESSAGE_BYTES);
      const example = await getApprovedLibraryAnswer(question);
      return example ? { matched: true, answer: example.answer } : { matched: false };
    } catch (error) {
      console.warn('Library answer lookup failed:', error.message);
      return { matched: false, error: error.message };
    }
  });

  ipcMain.on('glm-chat-stream', async (event, requestId, data) => {
    const controller = new AbortController();
    let receivedFirstChunk = false;
    const abortWhenRendererCloses = () => controller.abort();
    const sendEvent = payload => {
      if (!event.sender.isDestroyed()) event.sender.send('glm-chat-stream-event', { requestId, ...payload });
    };
    try {
      requireString(requestId, 'requestId', 128);
      const existing = activeGlmStreams.get(requestId);
      if (existing) existing.controller.abort();
      activeGlmStreams.set(requestId, { controller, sender: event.sender });
      event.sender.once('destroyed', abortWhenRendererCloses);
      if (!data || typeof data !== 'object') throw new Error('Invalid chat request');
      const { message, conversationHistory, language, action = 'chat' } = data;
      requireString(message, 'message', MAX_CHAT_MESSAGE_BYTES);
      if (!Array.isArray(conversationHistory) || conversationHistory.length > 100 || byteLength(conversationHistory) > 512 * 1024) {
        throw new Error('Invalid conversation history');
      }
      if (language !== undefined && !SUPPORTED_LANGUAGES.has(language)) throw new Error('Invalid language');
      if (!['chat', 'screenshot', 'microphone', 'system-audio'].includes(action)) throw new Error('Invalid credit action');

      const response = await chatWithGLMStream(
        message,
        chunk => {
          if (!receivedFirstChunk) {
            receivedFirstChunk = true;
            showOverlayWindow(BrowserWindow.fromWebContents(event.sender), { focus: false });
          }
          sendEvent({ type: 'chunk', chunk });
        },
        conversationHistory,
        language,
        controller.signal,
        action
      );
      sendEvent({ type: 'done', response });
    } catch (error) {
      console.error('GLM-5 stream error:', error.message);
      sendEvent(controller.signal.aborted
        ? { type: 'aborted' }
        : { type: 'error', error: error.message });
    } finally {
      if (!event.sender.isDestroyed()) event.sender.removeListener('destroyed', abortWhenRendererCloses);
      if (activeGlmStreams.get(requestId)?.controller === controller) activeGlmStreams.delete(requestId);
    }
  });

  ipcMain.on('glm-chat-stream-abort', (event, requestId) => {
    const activeStream = activeGlmStreams.get(requestId);
    if (activeStream?.sender === event.sender) activeStream.controller.abort();
  });

  /**
   * Screenshot Handler
   * Captures screenshot of specific display or current display
   */
  ipcMain.handle('capture-screenshot', async (event, displayId) => {
    try {
      // If no displayId provided, get the display for this window
      if (!displayId) {
        const win = BrowserWindow.fromWebContents(event.sender);
        for (const [id, window] of overlayWindows) {
          if (window === win) {
            displayId = id;
            break;
          }
        }
      }

      const imageData = await captureDisplay(displayId);
      return { success: true, imageData };
    } catch (error) {
      console.error('Screenshot error:', error.message);
      return { success: false, error: error.message };
    }
  });

  /**
   * Profile Storage Handlers
   * Manages resume data and job description in userData directory
   */
  
  // Check if user has completed onboarding
  ipcMain.handle('check-onboarding', async () => {
    try {
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      if (secureStorage.exists(settingsPath)) {
        const settings = secureStorage.readJson(settingsPath);
        return { onboarded: settings.onboarded || false };
      }
      return { onboarded: false };
    } catch (error) {
      console.error('Error checking onboarding:', error.message);
      return { onboarded: false };
    }
  });

  // Save profile data (from resume extraction)
  ipcMain.handle('save-profile', async (event, profileData) => {
    try {
      if (!profileData || typeof profileData !== 'object' || byteLength(profileData) > MAX_PROFILE_BYTES) {
        throw new Error('Invalid profile data');
      }
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      secureStorage.writeJson(profilePath, profileData);
      console.log('✅ Profile saved to:', profilePath);
      const sync = await syncProfileContext('/api/profile/resume', {
        data: profileData,
        source: 'desktop-resume-extraction'
      });
      return { success: true, sync };
    } catch (error) {
      console.error('Error saving profile:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Load profile data
  ipcMain.handle('load-profile', async () => {
    try {
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      if (secureStorage.exists(profilePath)) {
        const profile = secureStorage.readJson(profilePath);
        return { success: true, profile };
      }
      return { success: false, error: 'No profile found' };
    } catch (error) {
      console.error('Error loading profile:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Save job description
  ipcMain.handle('save-jd', async (event, jdText) => {
    try {
      requireString(jdText, 'job description', 512 * 1024);
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      secureStorage.writeText(jdPath, jdText);
      console.log('✅ Job description saved to:', jdPath);
      const sync = await syncProfileContext('/api/profile/job-description', { jobDescription: jdText });
      return { success: true, sync };
    } catch (error) {
      console.error('Error saving JD:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Load job description
  ipcMain.handle('load-jd', async () => {
    try {
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      if (secureStorage.exists(jdPath)) {
        const jd = secureStorage.readText(jdPath);
        return { success: true, jd };
      }
      return { success: false, error: 'No job description found' };
    } catch (error) {
      console.error('Error loading JD:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('conversation:load', async () => {
    try {
      const conversationPath = path.join(app.getPath('userData'), 'conversation.json');
      if (!secureStorage.exists(conversationPath)) return { success: true, messages: [] };
      const messages = secureStorage.readJson(conversationPath);
      return { success: true, messages: Array.isArray(messages) ? messages.slice(-MAX_CONVERSATION_MESSAGES) : [] };
    } catch (error) {
      console.error('Error loading conversation:', error.message);
      return { success: false, error: error.message, messages: [] };
    }
  });

  ipcMain.handle('conversation:save', async (event, messages) => {
    try {
      if (!Array.isArray(messages)) throw new Error('Invalid conversation');
      const boundedMessages = messages.slice(-MAX_CONVERSATION_MESSAGES).map(message => ({
        role: message?.role,
        content: message?.content
      }));
      if (boundedMessages.some(message => !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) {
        throw new Error('Invalid conversation message');
      }
      if (byteLength(boundedMessages) > MAX_CONVERSATION_BYTES) throw new Error('Conversation is too large');
      const conversationPath = path.join(app.getPath('userData'), 'conversation.json');
      secureStorage.writeJson(conversationPath, boundedMessages);
      return { success: true, messages: boundedMessages };
    } catch (error) {
      console.error('Error saving conversation:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('conversation:clear', async () => {
    try {
      const conversationPath = path.join(app.getPath('userData'), 'conversation.json');
      if (secureStorage.exists(conversationPath)) secureStorage.remove(conversationPath);
      return { success: true };
    } catch (error) {
      console.error('Error clearing conversation:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Mark onboarding as complete
  ipcMain.handle('complete-onboarding', async () => {
    try {
      if (!getBackendConnection()) {
        return { success: false, error: 'Sign in to your SmartyAI subscription before starting.' };
      }
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      const settings = { onboarded: true, completedAt: new Date().toISOString() };
      secureStorage.writeJson(settingsPath, settings);
      const contextSync = await syncStoredProfileContext();
      console.log('✅ Onboarding completed');
      return { success: true, contextSync };
    } catch (error) {
      console.error('Error completing onboarding:', error.message);
      return { success: false, error: error.message };
    }
  });
  
  /**
   * Upload Resume Handler
   * Extracts resume content and saves to profile.json
   */
  ipcMain.handle('upload-resume', async (event, uint8Array, filename) => {
    try {
      filename = safeFilename(filename);
      if (!(uint8Array instanceof Uint8Array) || uint8Array.byteLength > MAX_RESUME_BYTES) {
        throw new Error('Invalid resume data');
      }
      throw new Error('Resume upload is disabled in this demo. No file was transmitted.');
    } catch (error) {
      console.error('❌ Resume upload error:', error.message);
      return { success: false, error: error.message };
    }
  });

  // Get stored profile and JD
  ipcMain.handle('get-stored-profile', async () => {
    try {
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      
      let profile = null;
      let jobDescription = null;
      
      if (secureStorage.exists(profilePath)) {
        profile = secureStorage.readJson(profilePath);
      }
      
      if (secureStorage.exists(jdPath)) {
        jobDescription = secureStorage.readText(jdPath);
      }
      
      return { ok: true, profile, jobDescription };
    } catch (error) {
      console.error('Error loading stored profile:', error.message);
      return { ok: false, error: error.message };
    }
  });

  // Clear profile (for reset)
  ipcMain.handle('clear-profile', async () => {
    try {
      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      
      if (fs.existsSync(profilePath)) {
        fs.unlinkSync(profilePath);
      }
      
      if (fs.existsSync(jdPath)) {
        fs.unlinkSync(jdPath);
      }
      
      if (fs.existsSync(settingsPath)) {
        fs.unlinkSync(settingsPath);
      }
      
      console.log('✅ Profile cleared');
      return { ok: true };
    } catch (error) {
      console.error('Error clearing profile:', error.message);
      return { ok: false, error: error.message };
    }
  });

  /**
   * Native macOS Speech Recognition Handlers
   * SIMPLE APPROACH: Use Python SpeechRecognition with proper timeout
   * Proven to work, no complex compilation
   */
  
  // STT state
  let sttProcess = null;
  let dictationActive = false;
  
  // Start native macOS speech recognition (Python-based)
  ipcMain.handle('stt-start-native', async (event) => {
    console.log('\n========================================');
    console.log('🎙️ STT START HANDLER CALLED');
    console.log('========================================');
    
    try {
      if (dictationActive) {
        console.warn('⚠️ Speech recognition already active');
        return { success: false, error: 'Already listening' };
      }
      
      console.log('🎙️ Creating Python script...');
      
      // Python script using sounddevice + direct Google API
      // Bypasses FLAC converter issue
      const pythonScript = `
import sounddevice as sd
import vosk
import sys
import json
import signal
import os
import numpy as np
import queue

# Suppress audio errors
os.environ['SDL_AUDIODRIVER'] = 'dummy'

def signal_handler(sig, frame):
    print(json.dumps({"status": "stopped"}), flush=True)
    sys.exit(0)

signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)

VOSK_MODEL_PATH = "/tmp/vosk-model-small-en-us-0.15"

def recognize_with_vosk(audio_queue, sample_rate=16000):
    """Continuous recognition using Vosk"""
    try:
        # Load Vosk model
        if not os.path.exists(VOSK_MODEL_PATH):
            print(json.dumps({"error": "fatal", "message": "Vosk model not found"}), flush=True)
            return
        
        model = vosk.Model(VOSK_MODEL_PATH)
        recognizer = vosk.KaldiRecognizer(model, sample_rate)
        
        print(json.dumps({"debug": "Vosk model loaded successfully"}), flush=True)
        
        while True:
            data = audio_queue.get()
            if recognizer.AcceptWaveform(data):
                result = json.loads(recognizer.Result())
                text = result.get('text', '').strip()
                if text:
                    print(json.dumps({"transcript": text, "isFinal": True}), flush=True)
            else:
                # Partial result
                result = json.loads(recognizer.PartialResult())
                partial = result.get('partial', '').strip()
                if partial:
                    print(json.dumps({"transcript": partial, "isFinal": False}), flush=True)
                    
    except Exception as e:
        print(json.dumps({"error": "vosk_error", "message": str(e)}), flush=True)


try:
    print(json.dumps({"status": "listening"}), flush=True)
    print(json.dumps({"debug": "Initializing Vosk..."}), flush=True)
    
    sample_rate = 16000
    
    # Audio queue for Vosk
    audio_queue = queue.Queue()
    
    # Start Vosk recognizer thread
    import threading
    vosk_thread = threading.Thread(target=recognize_with_vosk, args=(audio_queue, sample_rate))
    vosk_thread.daemon = True
    vosk_thread.start()
    
    print(json.dumps({"debug": "Vosk thread started, listening..."}), flush=True)
    
    # Audio callback
    def audio_callback(indata, frames, time, status):
        if status:
            print(json.dumps({"debug": f"Audio status: {status}"}), flush=True)
        audio_queue.put(bytes(indata[:, 0] * 32767))  # Convert to int16 bytes
    
    # Stream audio continuously
    with sd.InputStream(samplerate=sample_rate, channels=1, dtype='float32', 
                        blocksize=8000, callback=audio_callback):
        print(json.dumps({"debug": "Audio stream active, speak now..."}), flush=True)
        
        while True:
            sd.sleep(100)  # Keep stream alive
                
except Exception as e:
    print(json.dumps({"error": "fatal", "message": str(e)}), flush=True)
    sys.exit(1)
`;
      
      dictationActive = true;
      const pythonExecutable = getPythonExecutable(['sounddevice', 'vosk', 'numpy']);
      if (!pythonExecutable) {
        dictationActive = false;
        return { success: false, error: 'Python 3 with sounddevice, vosk, and numpy is required for microphone transcription' };
      }

      sttProcess = spawn(pythonExecutable, ['-c', pythonScript], {
        stdio: ['ignore', 'pipe', 'pipe']
      });
      
      sttProcess.stdout.on('data', (data) => {
        try {
          const lines = data.toString().trim().split('\n');
          lines.forEach(line => {
            if (!line.startsWith('{')) return; // Skip non-JSON
            
            try {
              const message = JSON.parse(line);
              // Send ALL messages to renderer (including debug)
              event.sender.send('stt-status', message);
              
              // Also handle specific cases
              if (message.transcript) {
                event.sender.send('stt-transcript', {
                  transcript: message.transcript,
                  isFinal: true
                });
              } else if (message.error) {
                event.sender.send('stt-error', {
                  error: message.error,
                  message: message.message || ''
                });
              }
            } catch (parseError) {
              // Skip invalid JSON
            }
          });
        } catch (outerError) {
          console.error('STDOUT parse error:', outerError);
        }
      });
      
      sttProcess.stderr.on('data', (data) => {
        console.error('🐍 Python stderr:', data.toString());
      });
      
      sttProcess.on('error', (err) => {
        console.error('STT process error:', err);
        dictationActive = false;
        event.sender.send('stt-error', { error: 'process_error', message: err.message });
      });
      
      sttProcess.on('close', (code) => {
        console.log(`🐍 Python process exited with code ${code}`);
        dictationActive = false;
        sttProcess = null;
        event.sender.send('stt-status', { status: 'stopped' });
        
        if (code !== 0) console.error('❌ Python STT exited unexpectedly - check stderr above');
      });
      
      event.sender.send('stt-status', { status: 'listening' });
      console.log('✅ Speech recognition started');
      
      return { success: true };
      
    } catch (error) {
      console.error('❌ Failed to start speech recognition:', error);
      dictationActive = false;
      return { success: false, error: error.message };
    }
  });
  
  // Stop native speech recognition
  ipcMain.handle('stt-stop-native', async () => {
    try {
      if (sttProcess) {
        sttProcess.kill();
        sttProcess = null;
      }
      dictationActive = false;
      console.log('✅ Speech recognition stopped');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  /**
   * Resume Extraction Handler
   * Sends a user-selected resume to the extraction service, then stores and syncs the result.
   */
  ipcMain.handle('extract-resume-buffer', async (event, fileData) => {
    let tempFilePath = null;
    try {
      if (!fileData || typeof fileData.buffer !== 'string' || byteLength(fileData.buffer) > MAX_RESUME_BYTES * 1.4) {
        throw new Error('Invalid file data received');
      }
      fileData.name = safeFilename(fileData.name);
      requireString(fileData.type, 'file type', 100);
      const buffer = Buffer.from(fileData.buffer, 'base64');
      if (!buffer.length || buffer.length > MAX_RESUME_BYTES) throw new Error('Invalid resume data');

      tempFilePath = path.join(app.getPath('temp'), `resume-${Date.now()}-${fileData.name}`);
      fs.writeFileSync(tempFilePath, buffer, { mode: 0o600 });
      const form = new FormData();
      form.append('resume', fs.createReadStream(tempFilePath), {
        filename: fileData.name,
        contentType: fileData.type
      });
      const response = await axios.post('https://smarty-ai-ten.vercel.app/api/resumeextract', form, {
        headers: { ...form.getHeaders(), Accept: 'application/json' },
        maxContentLength: MAX_RESUME_BYTES,
        maxBodyLength: MAX_RESUME_BYTES,
        timeout: 30_000
      });
      if (!response.data || response.data.success === false) {
        throw new Error(response.data?.error || 'Extraction failed');
      }

      const profilePath = path.join(app.getPath('userData'), 'profile.json');
      secureStorage.writeJson(profilePath, response.data);
      const sync = await syncProfileContext('/api/profile/resume', {
        data: response.data,
        source: 'desktop-resume-extraction'
      });
      return { ok: true, data: response.data, sync };
    } catch (error) {
      console.error('❌ Resume extraction failed:', error.message);
      const errorMsg = error.response?.data?.error || error.message || 'Unknown error';
      return { ok: false, error: errorMsg };
    } finally {
      if (tempFilePath) fs.rmSync(tempFilePath, { force: true });
    }
  });

  /**
   * Screenshot OCR Handler
   * Captures screen and extracts text using the platform OCR runtime
   */
  ipcMain.handle('capture-screenshot-ocr', async (event) => {
    if (!['darwin', 'win32'].includes(process.platform)) {
      return {
        success: false,
        error: 'Screenshot OCR is not available on this platform.'
      };
    }
    return new Promise((resolve) => {
      const tempImagePath = path.join(os.tmpdir(), `smartyai-ocr-${Date.now()}-${process.pid}.png`);
      const requestingWindow = BrowserWindow.fromWebContents(event.sender);
      const displayId = requestingWindow?.__smartyDisplayId || screen.getPrimaryDisplay().id;

      captureDisplay(displayId).then(imageData => {
        const separatorIndex = imageData.indexOf(',');
        if (separatorIndex < 0) throw new Error('Screenshot data is invalid');
        fs.writeFileSync(tempImagePath, Buffer.from(imageData.slice(separatorIndex + 1), 'base64'));

        const helperPath = getBundledPath('native-ocr', process.platform === 'win32' ? 'windows_ocr.ps1' : 'vision_ocr');
        const command = process.platform === 'win32' ? 'powershell.exe' : helperPath;
        const args = process.platform === 'win32'
          ? ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', helperPath, '-ImagePath', tempImagePath]
          : [tempImagePath];
        const ocrProcess = spawn(command, args, { windowsHide: true });
        let output = '';
        let errorOutput = '';

        ocrProcess.stdout.on('data', data => { output += data.toString(); });
        ocrProcess.stderr.on('data', data => { errorOutput += data.toString(); });
        ocrProcess.on('error', error => {
          fs.rmSync(tempImagePath, { force: true });
          resolve({ success: false, error: `Failed to start screenshot OCR: ${error.message}` });
        });
        ocrProcess.on('close', code => {
          fs.rmSync(tempImagePath, { force: true });
          try {
            const result = JSON.parse(output);
            if (code !== 0 && result.success !== false) {
              resolve({ success: false, error: errorOutput || `Screenshot OCR exited with code ${code}` });
              return;
            }
            if (result.text) console.log('✅ Screenshot OCR extracted text');
            resolve(result);
          } catch {
            resolve({ success: false, error: errorOutput || output || `Screenshot OCR exited with code ${code}` });
          }
        });
      }).catch(error => {
        fs.rmSync(tempImagePath, { force: true });
        resolve({ success: false, error: error.message });
      });
    });
  });

  ipcMain.handle('check-windows-ocr-readiness', async () => {
    if (process.platform !== 'win32') return { success: false, status: 'unsupported' };
    return new Promise(resolve => {
      const helperPath = getBundledPath('native-ocr', 'windows_ocr.ps1');
      const child = spawn('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
        '-File', helperPath, '-CheckOnly'
      ], { windowsHide: true });
      let output = '';
      let errorOutput = '';
      child.stdout.on('data', data => { output += data.toString(); });
      child.stderr.on('data', data => { errorOutput += data.toString(); });
      child.on('error', error => resolve({ success: false, status: 'error', error: error.message }));
      child.on('close', code => {
        try {
          resolve(JSON.parse(output));
        } catch {
          resolve({ success: false, status: 'error', error: errorOutput || output || `Windows OCR check exited with code ${code}` });
        }
      });
    });
  });

  /**
   * Transcribe Audio Handler (Whisper)
   * Uses faster-whisper for offline STT
   * Supports both webm (from MediaRecorder) and raw PCM (from ScreenCaptureKit)
   */
  ipcMain.handle('transcribe-audio', (event, audioBuffer, language = 'en') => {
    if (!['darwin', 'win32'].includes(process.platform)) {
      return {
        success: false,
        error: 'Audio transcription is not available on this platform.'
      };
    }
    return new Promise((resolve) => {
      const buffer = Buffer.from(audioBuffer);
      if (buffer.length === 0 || buffer.length > MAX_AUDIO_BYTES || !SUPPORTED_LANGUAGES.has(language)) {
        resolve({ success: false, error: 'Invalid transcription request' });
        return;
      }
      const isWav = buffer.length > 12 && buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WAVE';
      const tempFile = path.join(os.tmpdir(), `recording-${Date.now()}-${process.pid}.wav`);
      if (process.platform === 'win32' && !isWav) {
        resolve({ success: false, error: 'Windows transcription requires WAV audio' });
        return;
      }
      fs.writeFileSync(tempFile, isWav ? buffer : rawPcm48kToWav16k(buffer));
      console.log(`🎵 Transcribing ${isWav ? 'microphone' : 'system'} audio with bundled Whisper`);
      transcribeWithWhisper(tempFile, language)
        .then((result) => {
          console.log('✅ Whisper transcription completed');
          resolve(result);
        })
        .catch((error) => {
          console.error('❌ Transcription failed:', error.message);
          resolve({ success: false, error: error.message });
        })
        .finally(() => fs.unlink(tempFile, () => {}));
    });
  });

  /**
   * Get desktop sources for system audio capture
   * Returns available windows/screens
   */
  ipcMain.handle('get-desktop-sources', async (event) => {
    try {
      console.log('🔍 [Main] get-desktop-sources called, attempting desktopCapturer.getSources()');
      
      const sources = await desktopCapturer.getSources({ 
        types: ['window', 'screen'],
        fetchWindowIcons: false,
        thumbnailSize: { width: 150, height: 150 }
      });
      
      console.log(`✅ [Main] Found ${sources.length} desktop sources`);
      const mappedSources = sources.map(source => ({
        id: source.id,
        name: source.name,
        thumbnail: source.thumbnail.toDataURL()
      }));
      
      console.log(`✅ [Main] Returning ${mappedSources.length} mapped sources`);
      return mappedSources;
    } catch (error) {
      console.error('❌ [Main] Failed to get desktop sources:', error);
      console.error('❌ [Main] Error stack:', error.stack);
      return { error: error.message || String(error) };
    }
  });
}

/**
 * Check and request Screen Recording permission (macOS Sonoma+)
 * Required for overlay to appear over fullscreen apps AND screen-sharing
 * Without this, WindowServer blocks compositing on fullscreen Spaces
 */
async function ensureScreenRecordingPermission() {
  if (process.platform !== 'darwin') return true;

  const status = systemPreferences.getMediaAccessStatus('screen');
  console.log('Screen Recording permission status:', status);

  if (status !== 'granted') {
    console.log('⚠️ Screen Recording permission NOT granted - requesting...');

    // Trigger macOS permission popup by attempting to capture screen
    try {
      await desktopCapturer.getSources({ 
        types: ['screen'], 
        thumbnailSize: { width: 1, height: 1 } 
      });
    } catch (e) {
      console.log('Permission prompt triggered:', e.message);
    }

    // Open System Settings > Privacy & Security > Screen Recording
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');

    console.log('⚠️ GRANT Screen Recording permission, then RESTART the app!');
    console.log('⚠️ Overlay will ONLY work after permission + restart!');
    
    return false;
  }
  
  console.log('✅ Screen Recording permission granted - overlay will work!');
  return true;
}

/**
 * App Lifecycle Events
 */

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    for (const win of overlayWindows.values()) {
      if (!win.isDestroyed() && !win.__smartyManuallyHidden) win.showInactive();
    }
  });
}

// Create windows when Electron is ready
app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  importLegacyUserData();
  setupCapabilityManager();
  recordingStore = new SessionStore(path.join(app.getPath('userData'), 'sessions'));
  console.info(`[RECORDING] Session storage: ${recordingStore.rootDirectory}`);

  if (process.platform === 'win32') {
    session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
      const trustedFrame = request.frame?.top === request.frame
        && [...overlayWindows.values()].some(win => !win.isDestroyed() && win.webContents.mainFrame === request.frame)
        && isAllowedRendererUrl(request.frame.url);
      if (!trustedFrame) {
        callback({});
        return;
      }

      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          fetchWindowIcons: false,
          thumbnailSize: { width: 1, height: 1 }
        });
        const source = sources.find(candidate => typeof candidate?.id === 'string' && candidate.id.startsWith('screen:'));
        callback(source ? { video: source, audio: 'loopback' } : {});
      } catch (error) {
        console.error('Windows display-media source selection failed:', error.message);
        callback({});
      }
    }, { useSystemPicker: false });
  }

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const mediaTypes = details.mediaTypes || [];
    const trustedMedia = permission === 'media' && mediaTypes.every(type => type === 'audio' || type === 'video');
    const trustedDisplayCapture = permission === 'display-capture';
    callback(isTrustedWebContents(webContents) && (trustedMedia || trustedDisplayCapture));
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    return isTrustedWebContents(webContents) && (permission === 'media' || permission === 'display-capture');
  });

  // Setup display event handlers first
  setupDisplayEventHandlers();
  
  // Setup IPC handlers (only once - check if already setup)
  if (!app.ipcHandlersSetup) {
    setupIPCHandlers();
    app.ipcHandlersSetup = true;
  }

  // Create overlay windows for all existing displays
  createOverlaysForAllDisplays();
  registerMeetingShortcuts();

  // macOS: Recreate windows when dock icon is clicked
  app.on('activate', () => {
    if (overlayWindows.size === 0) {
      createOverlaysForAllDisplays();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  void stopActiveSystemAudio('all windows closed');

  // On macOS, keep app running even when all windows are closed
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Clean up before quitting
let quitAfterAudioCleanup = false;
app.on('before-quit', (event) => {
  if (quitAfterAudioCleanup) return;

  event.preventDefault();
  globalShortcut.unregisterAll();
  const stopRecording = recordingSession && ['RECORDING', 'PAUSED'].includes(recordingSession.state)
    ? recordingSession.stop({ waitForProcessing: false }).catch(error => console.error('Recording shutdown failed:', error.message))
    : Promise.resolve();
  Promise.all([stopActiveSystemAudio('application quitting'), stopRecording]).finally(() => {
    quitAfterAudioCleanup = true;
    closeAllOverlayWindows();
    app.quit();
  });
});

// Re-assert always-on-top when app loses focus — ALL platforms
app.on('browser-window-blur', () => {
  overlayWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.setAlwaysOnTop(true, 'screen-saver', 1);
    }
  });
});
