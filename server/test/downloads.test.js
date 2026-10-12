import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const macFileName = 'SmartyAI-1.0.9-mac-arm64-interna-091026.dmg';

async function getFreePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

function waitForServer(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Backend did not start')), 5_000);
    child.once('exit', code => reject(new Error(`Backend exited with code ${code}`)));
    child.stdout.on('data', chunk => {
      if (chunk.toString().includes('SmartyAI GLM proxy listening on http://')) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
}

test('latest download API streams the configured backend artifact', async () => {
  const downloadsDirectory = await mkdtemp(path.join(os.tmpdir(), 'smartyai-downloads-'));
  const port = await getFreePort();
  const fileContents = Buffer.from('test-dmg-contents');
  await writeFile(path.join(downloadsDirectory, macFileName), fileContents);

  const backend = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      MONGODB_URI: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      BEDROCK_MANTLE_API_KEY: 'test-provider-key',
      MAC_DOWNLOAD_URL: '',
      WINDOWS_DOWNLOAD_URL: '',
      DOWNLOADS_DIR: downloadsDirectory
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await waitForServer(backend);
    const baseUrl = `http://127.0.0.1:${port}/api/downloads/latest`;

    const headResponse = await fetch(`${baseUrl}/mac`, { method: 'HEAD' });
    assert.equal(headResponse.status, 200);
    assert.equal(headResponse.headers.get('content-length'), String(fileContents.length));
    assert.match(headResponse.headers.get('content-disposition'), new RegExp(macFileName));
    assert.equal(headResponse.headers.get('accept-ranges'), 'bytes');

    const rangeResponse = await fetch(`${baseUrl}/mac`, { headers: { Range: 'bytes=0-3' } });
    assert.equal(rangeResponse.status, 206);
    assert.equal(await rangeResponse.text(), 'test');
    assert.equal(rangeResponse.headers.get('content-range'), `bytes 0-3/${fileContents.length}`);

    assert.equal((await fetch(`${baseUrl}/linux`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/windows`)).status, 404);
  } finally {
    backend.kill();
    await rm(downloadsDirectory, { recursive: true, force: true });
  }
});

test('latest download API redirects to the configured public artifact', async () => {
  const port = await getFreePort();
  const publicUrl = 'https://smartyai-downloads-807857683817.s3.ap-southeast-2.amazonaws.com/custom-mac.dmg';
  const backend = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      MONGODB_URI: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      BEDROCK_MANTLE_API_KEY: 'test-provider-key',
      MAC_DOWNLOAD_URL: publicUrl
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await waitForServer(backend);
    const response = await fetch(`http://127.0.0.1:${port}/api/downloads/latest/mac`, {
      method: 'HEAD',
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), publicUrl);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=300');
  } finally {
    backend.kill();
  }
});

test('latest Mac download API defaults to the current 1.0.9 artifact', async () => {
  const port = await getFreePort();
  const environment = { ...process.env };
  delete environment.MAC_DOWNLOAD_URL;
  const backend = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...environment,
      PORT: String(port),
      MONGODB_URI: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      BEDROCK_MANTLE_API_KEY: 'test-provider-key'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await waitForServer(backend);
    const response = await fetch(`http://127.0.0.1:${port}/api/downloads/latest/mac`, {
      method: 'HEAD',
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'),
      `https://smartyai-downloads-807857683817.s3.ap-southeast-2.amazonaws.com/${macFileName}`);
  } finally {
    backend.kill();
  }
});

test('latest Windows download API defaults to the current public installer', async () => {
  const port = await getFreePort();
  const environment = { ...process.env };
  delete environment.WINDOWS_DOWNLOAD_URL;
  const backend = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...environment,
      PORT: String(port),
      MONGODB_URI: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      BEDROCK_MANTLE_API_KEY: 'test-provider-key'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await waitForServer(backend);
    const response = await fetch(`http://127.0.0.1:${port}/api/downloads/latest/windows`, {
      method: 'HEAD',
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'),
      'https://smartyai-downloads-807857683817.s3.ap-southeast-2.amazonaws.com/SmartyAI-Setup-1.0.9-x64+-091026-1928.exe');
  } finally {
    backend.kill();
  }
});