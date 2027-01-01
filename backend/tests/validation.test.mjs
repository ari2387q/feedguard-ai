import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const express = require('express');
const spamRouter = require('../dist/routes/spam.js').default;
const toxicRouter = require('../dist/routes/toxic.js').default;
const classifyRouter = require('../dist/routes/classify.js').default;
const analyzeRouter = require('../dist/routes/analyze.js').default;

const app = express();
app.use(express.json());
app.use('/api/spam', spamRouter);
app.use('/api/toxic', toxicRouter);
app.use('/api/classify', classifyRouter);
app.use('/api/analyze', analyzeRouter);

function request(server, path, body) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const data = JSON.stringify(body);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
      },
      (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(out) }));
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

test('backend routes reject missing and oversized text with 400', async () => {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    for (const path of ['/api/spam', '/api/toxic', '/api/classify', '/api/analyze']) {
      const emptyRes = await request(server, path, { text: '   ' });
      assert.equal(emptyRes.status, 400, `${path} should reject blank text`);

      const longRes = await request(server, path, { text: 'a'.repeat(5001) });
      assert.equal(longRes.status, 400, `${path} should reject >5000 chars`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
