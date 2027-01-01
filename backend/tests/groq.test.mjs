import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { analyzeContent } = require('../dist/lib/groq.js');

function makeMockClient(handler) {
  return {
    chat: {
      completions: {
        create: handler,
      },
    },
  };
}

test('analyzeContent returns parsed result and caches subsequent identical requests', async () => {
  let calls = 0;
  const mock = makeMockClient(async () => {
    calls++;
    return {
      choices: [
        {
          message: {
            content: '```json\n{"toxic":false,"ragebait":true,"clickbait":false,"reason":"Provocative framing."}\n```',
          },
        },
      ],
    };
  });

  const first = await analyzeContent('Unique provocative post 1', mock);
  const second = await analyzeContent('Unique provocative post 1', mock);
  assert.equal(calls, 1, 'Second identical call should hit backend cache');
  assert.deepEqual(first, {
    toxic: false,
    ragebait: true,
    clickbait: false,
    reason: 'Provocative framing.',
  });
  assert.deepEqual(second, first);
});

test('analyzeContent throws on malformed JSON and does not cache failure as clean', async () => {
  let calls = 0;
  const mock = makeMockClient(async () => {
    calls++;
    if (calls === 1) {
      return { choices: [{ message: { content: 'not valid json at all' } }] };
    }
    return {
      choices: [
        { message: { content: '{"toxic":true,"ragebait":false,"clickbait":false,"reason":"Insult."}' } },
      ],
    };
  });

  await assert.rejects(() => analyzeContent('Malformed test post', mock), /Groq analysis failed/);
  // Subsequent call must retry API rather than returning a cached clean result
  const retry = await analyzeContent('Malformed test post', mock);
  assert.equal(retry.toxic, true);
  assert.equal(calls, 2);
});

test('analyzeContent throws when required boolean fields are missing', async () => {
  const mock = makeMockClient(async () => ({
    choices: [{ message: { content: '{"toxic":"yes","reason":"bad"}' } }],
  }));

  await assert.rejects(() => analyzeContent('Missing booleans post', mock), /missing required boolean/i);
});

test('analyzeContent retries once on 429 and succeeds if second attempt passes', async () => {
  let calls = 0;
  const mock = makeMockClient(async () => {
    calls++;
    if (calls === 1) {
      const err = new Error('Rate limited');
      err.status = 429;
      throw err;
    }
    return {
      choices: [
        { message: { content: '{"toxic":false,"ragebait":false,"clickbait":false,"reason":"Benign."}' } },
      ],
    };
  });

  const res = await analyzeContent('Retry 429 post', mock);
  assert.equal(calls, 2);
  assert.equal(res.toxic, false);
});

test('analyzeContent throws after exhausted 5xx retries or timeout', async () => {
  let calls = 0;
  const mock = makeMockClient(async () => {
    calls++;
    const err = new Error('Service unavailable');
    err.status = 503;
    throw err;
  });

  await assert.rejects(() => analyzeContent('503 exhausted post', mock), /Groq analysis failed/);
  assert.equal(calls, 2);

  const timeoutMock = makeMockClient(async () => {
    throw new Error('Request timed out');
  });
  await assert.rejects(() => analyzeContent('Timeout post', timeoutMock), /timed out/i);
});
