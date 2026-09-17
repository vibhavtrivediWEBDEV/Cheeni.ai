const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { PlatformNode } = require('./platformNode');

class WindowsNode extends PlatformNode {
  constructor(options = {}) {
    const home = os.homedir();
    super({
      ...options,
      roots: options.roots || {
        documents: path.join(home, 'Documents'),
        desktop: path.join(home, 'Desktop'),
        downloads: path.join(home, 'Downloads')
      }
    });
    this.desktopCapturer = options.desktopCapturer;
  }

  async getSystemAudioSource() {
    if (!this.desktopCapturer || typeof this.desktopCapturer.getSources !== 'function') {
      throw new Error('Windows system-audio source selection is unavailable');
    }
    const sources = await this.desktopCapturer.getSources({
      types: ['screen'],
      fetchWindowIcons: false,
      thumbnailSize: { width: 1, height: 1 }
    });
    const source = sources.find(candidate => typeof candidate?.id === 'string' && candidate.id.startsWith('screen:'));
    if (!source) throw new Error('No Windows display source is available');
    return { id: source.id, name: source.name };
  }

  async launchApp({ applicationPath }) {
    const resolved = path.resolve(applicationPath || '');
    const programRoots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map(root => path.resolve(root) + path.sep);
    if (!programRoots.some(root => resolved.startsWith(root)) || path.extname(resolved).toLowerCase() !== '.exe') {
      throw new Error('Application path is not allowed');
    }
    const error = await this.shell.openPath(resolved);
    if (error) throw new Error(error);
    return { launched: true, applicationPath: resolved };
  }

  controlApp(action, applicationName) {
    if (!['close', 'focus'].includes(action) || !/^[\w .+-]{1,100}$/.test(applicationName || '')) {
      throw new Error('Invalid application control request');
    }
    const command = action === 'close'
      ? '$process = Get-Process -Name $args[0] -ErrorAction Stop; $process.CloseMainWindow() | Out-Null'
      : '$process = Get-Process -Name $args[0] -ErrorAction Stop; Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.Interaction]::AppActivate($process.Id)';
    return new Promise((resolve, reject) => {
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command, applicationName], { windowsHide: true, stdio: 'ignore' });
      child.once('error', reject);
      child.once('exit', code => code === 0 ? resolve({ success: true }) : reject(new Error(`Application ${action} failed`)));
    });
  }
}

module.exports = { WindowsNode };