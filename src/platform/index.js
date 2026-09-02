const { MacNode } = require('./macNode');
const { WindowsNode } = require('./windowsNode');

function createPlatformNode(options = {}, platform = process.platform) {
  if (platform === 'darwin') return new MacNode(options);
  if (platform === 'win32') return new WindowsNode(options);
  throw new Error(`Unsupported platform: ${platform}`);
}

module.exports = { createPlatformNode, MacNode, WindowsNode };