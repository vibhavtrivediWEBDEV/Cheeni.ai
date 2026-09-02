const fs = require('fs');
const path = require('path');

class PlatformNode {
  constructor({ roots, shell, captureDisplay }) {
    this.roots = roots;
    this.shell = shell;
    this.captureDisplay = captureDisplay;
  }

  resolveRoot(rootName) {
    const root = this.roots[rootName];
    if (!root) throw new Error(`Unsupported filesystem root: ${rootName}`);
    return path.resolve(root);
  }

  resolveInsideRoot(rootName, relativePath = '') {
    const root = this.resolveRoot(rootName);
    const target = path.resolve(root, relativePath);
    if (target !== root && !target.startsWith(root + path.sep)) throw new Error('Path escapes the allowed root');
    return target;
  }

  async search({ root, query, maxResults = 20 }) {
    if (typeof query !== 'string' || !query.trim() || query.length > 200) throw new Error('Invalid search query');
    const rootPath = this.resolveRoot(root);
    const expected = query.toLocaleLowerCase();
    const results = [];
    const pending = [rootPath];

    while (pending.length && results.length < Math.min(maxResults, 100)) {
      const directory = pending.shift();
      let entries;
      try {
        entries = await fs.promises.readdir(directory, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const entryPath = path.join(directory, entry.name);
        if (entry.name.toLocaleLowerCase().includes(expected)) results.push(entryPath);
        if (entry.isDirectory()) pending.push(entryPath);
        if (results.length >= Math.min(maxResults, 100)) break;
      }
    }
    return { found: results.length > 0, results };
  }

  async read({ root, relativePath }) {
    const target = this.resolveInsideRoot(root, relativePath);
    const stat = await fs.promises.stat(target);
    if (!stat.isFile() || stat.size > 5 * 1024 * 1024) throw new Error('File is unavailable or too large');
    return { path: target, content: await fs.promises.readFile(target, 'utf8') };
  }

  async write({ root, relativePath, content }) {
    if (typeof content !== 'string' || Buffer.byteLength(content) > 5 * 1024 * 1024) throw new Error('Invalid file content');
    const target = this.resolveInsideRoot(root, relativePath);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, content, { encoding: 'utf8', mode: 0o600 });
    return { path: target, bytesWritten: Buffer.byteLength(content) };
  }

  async move({ root, from, to }) {
    const source = this.resolveInsideRoot(root, from);
    const destination = this.resolveInsideRoot(root, to);
    await fs.promises.rename(source, destination);
    return { from: source, to: destination };
  }

  rename(payload) {
    return this.move(payload);
  }

  async openInFileManager({ root, relativePath }) {
    const target = this.resolveInsideRoot(root, relativePath);
    this.shell.showItemInFolder(target);
    return { opened: true, path: target };
  }

  async captureScreen({ displayId } = {}) {
    if (typeof this.captureDisplay !== 'function') throw new Error('Screen capture is unavailable');
    return { imageData: await this.captureDisplay(displayId) };
  }
}

module.exports = { PlatformNode };