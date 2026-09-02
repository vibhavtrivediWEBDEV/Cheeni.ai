const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { PlatformNode } = require('./platformNode');

class MacNode extends PlatformNode {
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
  }

  async launchApp({ applicationPath }) {
    const resolved = path.resolve(applicationPath || '');
    const allowed = resolved.startsWith('/Applications/') || resolved.startsWith(path.join(os.homedir(), 'Applications') + path.sep);
    if (!allowed || path.extname(resolved) !== '.app') throw new Error('Application path is not allowed');
    const error = await this.shell.openPath(resolved);
    if (error) throw new Error(error);
    return { launched: true, applicationPath: resolved };
  }

  controlApp(action, applicationName) {
    if (!['close', 'focus'].includes(action) || !/^[\w .+-]{1,100}$/.test(applicationName || '')) {
      throw new Error('Invalid application control request');
    }
    const command = action === 'close' ? 'quit' : 'activate';
    const script = `on run argv\ntell application (item 1 of argv) to ${command}\nend run`;
    return new Promise((resolve, reject) => {
      const child = spawn('/usr/bin/osascript', ['-e', script, applicationName], { stdio: 'ignore' });
      child.once('error', reject);
      child.once('exit', code => code === 0 ? resolve({ success: true }) : reject(new Error(`Application ${action} failed`)));
    });
  }
}

module.exports = { MacNode };