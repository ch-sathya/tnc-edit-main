import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useBadgePreferences } from '../useBadgePreferences';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  toast.mockClear();
});

it('keeps individual categories scoped to the account and updates other mounted views', () => {
  const settings = renderHook(() => useBadgePreferences('a'));
  const bell = renderHook(({ id }) => useBadgePreferences(id), { initialProps: { id: 'a' } });
  act(() => settings.result.current.setEnabled('message', false));
  expect(bell.result.current.enabled('message')).toBe(false);
  expect(bell.result.current.enabled('room_invite')).toBe(true);
  bell.rerender({ id: 'b' });
  expect(bell.result.current.enabled('message')).toBe(true);
  bell.rerender({ id: 'a' });
  expect(bell.result.current.enabled('message')).toBe(false);
  act(() => settings.result.current.setEnabled('message', true));
  expect(bell.result.current.enabled('message')).toBe(true);
});

it('does not report a saved preference when the browser rejects storage', () => {
  const { result } = renderHook(() => useBadgePreferences('a'));
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
  act(() => result.current.setEnabled('message', false));
  expect(result.current.enabled('message')).toBe(true);
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
});
