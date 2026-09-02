const fs = require('fs');
const os = require('os');
const path = require('path');
const { MacNode, WindowsNode } = require('../src/platform');

async function verify(NodeType) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartyai-platform-'));
  const node = new NodeType({ roots: { documents: root }, shell: {} });
  try {
    await node.write({ root: 'documents', relativePath: 'resume.txt', content: 'verified' });
    const search = await node.search({ root: 'documents', query: 'resume' });
    if (!search.found || search.results.length !== 1) throw new Error(`${NodeType.name} search failed`);
    const read = await node.read({ root: 'documents', relativePath: 'resume.txt' });
    if (read.content !== 'verified') throw new Error(`${NodeType.name} read failed`);
    let escaped = false;
    try { await node.read({ root: 'documents', relativePath: '../outside.txt' }); } catch { escaped = true; }
    if (!escaped) throw new Error(`${NodeType.name} allowed root escape`);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

Promise.all([verify(MacNode), verify(WindowsNode)])
  .then(() => console.log('MacNode and WindowsNode capability parity verified'))
  .catch(error => { console.error(error.message); process.exitCode = 1; });