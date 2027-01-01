import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Load heuristic functions from twitter.js in an isolated sandbox
const src = fs.readFileSync(new URL('../content/twitter.js', import.meta.url), 'utf8');
const start = src.indexOf('// Local Heuristic Scoring');
const end = src.indexOf('//Badge Injection');
assert.ok(start !== -1 && end !== -1, 'Could not locate heuristic block in twitter.js');

const snippet = src.slice(start, end) + '\n;({ normalizeText, normalizeLeetspeak, scoreHeuristics });';
const { scoreHeuristics } = vm.runInNewContext(snippet, {});

test('does not false-positive on "Wake up" football meme', () => {
  const res = scoreHeuristics("Wake up bro, it's 2012");
  assert.equal(res.ragebaitScore, 0);
  assert.equal(res.toxicScore, 0);
});

test('does not match "die" inside "diet" or "studies"', () => {
  const res = scoreHeuristics('High-protein diet studies show steady results');
  assert.equal(res.toxicScore, 0);
});

test('flags crypto giveaway + URL shortener + mention flood as spam', () => {
  const res = scoreHeuristics('Claim your FREE $SOL airdrop at bit.ly/xyz123 @a @b @c @d');
  assert.ok(res.spamScore >= 65, `Expected spamScore >= 65, got ${res.spamScore}`);
  assert.ok(res.signals.includes('suspicious_link'));
  assert.ok(res.signals.includes('crypto_giveaway'));
  assert.ok(res.signals.includes('mention_flood'));
});

test('detects Unicode full-width and leetspeak severe toxicity', () => {
  const res = scoreHeuristics('ｋｙｓ you r3tard');
  assert.ok(res.toxicScore >= 65, `Expected toxicScore >= 65, got ${res.toxicScore}`);
  assert.ok(res.signals.includes('severe_toxic'));
});

test('down-weights quoted or reported speech', () => {
  const direct = scoreHeuristics('You are a worthless loser');
  const quoted = scoreHeuristics('"You are a worthless loser" he said in the clip');
  assert.ok(quoted.toxicScore < direct.toxicScore);
});
