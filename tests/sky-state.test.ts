import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeSkyState, dayKeyAt, type SkyTask } from '../src/sky-state.ts';

const settings = { dayStartHour: 4, carryOver: true };
const now = new Date(2026, 11, 12, 12);
const task = (overrides: Partial<SkyTask> = {}): SkyTask => ({
  dayKey: '2026-12-12', completedAt: null, dueAt: null, ...overrides,
});

test('distinguishes an empty day, open tasks and a clear sky', () => {
  assert.equal(computeSkyState([], now, settings).emptyDay, true);
  const open = computeSkyState([task()], now, settings);
  assert.equal(open.visibleClouds, 1);
  assert.equal(open.haze, true);
  assert.equal(open.clear, false);
  const complete = computeSkyState([task({ completedAt: now.getTime() })], now, settings);
  assert.equal(complete.clear, true);
  assert.equal(complete.haze, false);
  assert.equal(complete.emptyDay, false);
});

test('rain starts at two overdue tasks and clouds are capped at eight', () => {
  const late = task({ dueAt: now.getTime() - 1 });
  assert.equal(computeSkyState([late], now, settings).rain, false);
  const state = computeSkyState([late, late, ...Array.from({ length: 9 }, () => task())], now, settings);
  assert.equal(state.rain, true);
  assert.equal(state.overdueTasks, 2);
  assert.equal(state.visibleClouds, 8);
  assert.equal(computeSkyState([task({ dueAt: now.getTime() })], now, settings).overdueTasks, 0);
});

test('day rollover respects the configured start and carry-over setting', () => {
  assert.equal(dayKeyAt(new Date(2026, 11, 12, 3, 59), 4), '2026-12-11');
  assert.equal(dayKeyAt(new Date(2026, 11, 12, 4), 4), '2026-12-12');
  const old = task({ dayKey: '2026-12-11' });
  assert.equal(computeSkyState([old], now, settings).openTasks, 1);
  assert.equal(computeSkyState([old], now, { ...settings, carryOver: false }).openTasks, 0);
  assert.equal(computeSkyState([task({ dayKey: '2026-12-13' })], now, settings).openTasks, 0);
});

test('counts completions in the current local day and ignores deleted entries', () => {
  const early = new Date(2026, 11, 12, 3, 59).getTime();
  const current = new Date(2026, 11, 12, 4).getTime();
  const state = computeSkyState([task({ completedAt: early }), task({ completedAt: current }), task({ deleted: true })], now, settings);
  assert.equal(state.completedToday, 1);
  assert.equal(state.openTasks, 0);
});

test('time phases change at the specified boundaries', () => {
  for (const [hour, minute, phase] of [[4, 59, 'night'], [5, 0, 'dawn'], [7, 0, 'day'], [16, 30, 'golden-hour'], [18, 0, 'sunset'], [20, 0, 'night']] as const) {
    assert.equal(computeSkyState([], new Date(2026, 11, 12, hour, minute), settings).phase, phase);
  }
});

test('rejects invalid day-start settings', () => {
  assert.throws(() => dayKeyAt(now, 24), RangeError);
});

test('the current-day projection classifies empty and completed legacy rows', async () => {
  const { currentWeather } = await import('../src/sky-state');
  assert.equal(currentWeather(0,0,0).emptyDay,true);
  assert.equal(currentWeather(0,0,3).clear,true);
  assert.equal(currentWeather(12,2,3).visibleClouds,8);
});
