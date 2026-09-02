const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { CapabilityManager } = require('../src/services/capabilityManager');
const { MacNode } = require('../src/platform');

app.whenReady().then(async () => {
  const testDirectory = path.join(app.getPath('temp'), `smartyai-capabilities-${process.pid}`);
  const manager = new CapabilityManager(path.join(testDirectory, 'state.enc'));
  const platformNode = new MacNode({ roots: { documents: testDirectory }, shell: {} });
  manager.register('filesystem.search.documents', async () => ({ found: false }));
  manager.register('filesystem.search.desktop', async () => ({ found: true, path: '/verified/resume.pdf' }));
  manager.register('filesystem.write.documents', payload => platformNode.write({ root: 'documents', ...payload }));

  try {
    let operation = await manager.requestSequence({
      source: 'telegram',
      steps: [
        { capability: 'filesystem.search.documents' },
        { capability: 'filesystem.search.desktop' }
      ]
    });
    if (operation.status !== 'pending' || operation.currentStep !== 0) throw new Error('Operation did not enter pending state');

    let remoteBlocked = false;
    try {
      await manager.resolve(operation.operationId, 'allow-once', 'telegram');
    } catch {
      remoteBlocked = true;
    }
    if (!remoteBlocked) throw new Error('Remote channel resolved a local permission');

    operation = await manager.resolve(operation.operationId, 'allow-once');
    if (operation.status !== 'pending' || operation.currentStep !== 1) throw new Error('Operation did not resume to the next step');
    operation = await manager.resolve(operation.operationId, 'always-allow');
    if (operation.status !== 'completed' || operation.result?.path !== '/verified/resume.pdf') throw new Error('Operation did not complete with its actual result');

    manager.revoke('filesystem.search.desktop');

    operation = await manager.request({
      source: 'desktop',
      capability: 'filesystem.write.documents',
      payload: { relativePath: 'verified.txt', content: 'capability controlled' }
    });
    if (operation.status !== 'pending' || fs.existsSync(path.join(testDirectory, 'verified.txt'))) {
      throw new Error('Platform operation executed before permission was granted');
    }
    operation = await manager.resolve(operation.operationId, 'allow-once');
    if (operation.status !== 'completed' || fs.readFileSync(path.join(testDirectory, 'verified.txt'), 'utf8') !== 'capability controlled') {
      throw new Error('Platform operation did not resume after permission was granted');
    }
    const duplicateResolution = await manager.resolve(operation.operationId, 'allow-once');
    if (duplicateResolution.status !== 'completed' || JSON.stringify(duplicateResolution.result) !== JSON.stringify(operation.result)) {
      throw new Error('Duplicate permission resolution was not idempotent');
    }
    console.log('Capability queue and local-only permission resolution verified');
  } finally {
    fs.rmSync(testDirectory, { recursive: true, force: true });
    app.quit();
  }
}).catch(error => {
  console.error(error.message);
  app.exit(1);
});