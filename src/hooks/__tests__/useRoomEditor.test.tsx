import { afterEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useRoomEditor } from '../useRoomEditor';
const key = 'tnc:editor:v1';
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(key);
});
it('restores saved preferences and resets them across room visits', () => {
  const one = renderHook(useRoomEditor);
  act(() => one.result.current.update({ indent: 4, font: 20, wrap: false }));
  one.unmount();
  const two = renderHook(useRoomEditor);
  expect(two.result.current.settings).toMatchObject({
    indent: 4,
    font: 20,
    wrap: false,
  });
  act(() => two.result.current.reset());
  expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
    indent: 2,
    font: null,
    wrap: true,
  });
});
it('falls back to safe defaults for invalid persisted settings', () => {
  localStorage.setItem(key, '{"indent":300}');
  expect(renderHook(useRoomEditor).result.current.settings.indent).toBe(2);
});
it('keeps changes in memory when storage is unavailable', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('unavailable');
  });
  const { result } = renderHook(useRoomEditor);
  act(() => result.current.update({ wrap: false }));
  expect(result.current.settings.wrap).toBe(false);
  expect(result.current.saved).toBe(false);
});
