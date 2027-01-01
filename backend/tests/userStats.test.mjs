import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { computeWeeklySummary } = require('../dist/services/userService.js');

test('computeWeeklySummary computes 7-day totals, rates, and week-over-week delta', () => {
  const now = new Date('2027-01-01T12:00:00Z');
  const dailyStats = [
    { date: '2027-01-01', timeSpent: 300, filtered: 0, tweetsScanned: 100, toxicBlocked: 10, spamBlocked: 5 },
    { date: '2026-12-30', timeSpent: 120, filtered: 0, tweetsScanned: 100, toxicBlocked: 5, spamBlocked: 5 },
    { date: '2026-12-22', timeSpent: 200, filtered: 0, tweetsScanned: 50, toxicBlocked: 8, spamBlocked: 2 },
  ];

  const summary = computeWeeklySummary(dailyStats, now);
  assert.equal(summary.toxicBlocked, 15);
  assert.equal(summary.spamBlocked, 10);
  assert.equal(summary.tweetsScanned, 200);
  assert.equal(summary.timeSpent, 420);
  assert.equal(summary.toxicRate, 7.5);
  assert.equal(summary.spamRate, 5);
  assert.equal(summary.prevWeekBlocked, 10);
  assert.equal(summary.blockedDeltaPct, 150);
});
