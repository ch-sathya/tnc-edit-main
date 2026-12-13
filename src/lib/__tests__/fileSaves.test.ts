import { afterEach, expect, it, vi } from 'vitest';
import { fileSaves } from '../fileSaves';

afterEach(() => { vi.useRealTimers(); });

it('debounces individual files without dropping a previous tab', async () => {
  vi.useFakeTimers();
  const queue = fileSaves();
  const saved: string[] = [];
  for (const value of ['a1', 'b1', 'a2']) {
    queue.schedule(value[0], async () => { saved.push(value); });
  }
  await vi.advanceTimersByTimeAsync(2000);
  expect(saved).toEqual(['b1', 'a2']);
});

it('keeps slow saves in order and skips pending writes on explicit save', async () => {
  const queue = fileSaves();
  const saved: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const first = queue.write('a', async () => { await gate; saved.push('first'); });
  queue.schedule('a', async () => { saved.push('stale'); });
  const last = queue.write('a', async () => { saved.push('last'); });
  await Promise.resolve();
  expect(saved).toEqual([]);
  release();
  await Promise.all([first, last]);
  expect(saved).toEqual(['first', 'last']);
  expect(queue.busy('a')).toBe(false);
});

it('flushes on navigation and cancels deleted files', async () => {
  const queue = fileSaves();
  const saved = vi.fn(async () => {});
  queue.schedule('keep', saved);
  queue.schedule('remove', saved);
  queue.cancel('remove');
  queue.flush();
  await Promise.resolve();
  expect(saved).toHaveBeenCalledTimes(1);
});
