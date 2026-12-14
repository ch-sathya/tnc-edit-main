import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAuth } from '../useAuth';

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(), getSession: vi.fn(), unsubscribe: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth } }));

it('never restores an expired identity after a later auth event', async () => {
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: auth } });
  let restore!: (value: unknown) => void;
  auth.getSession.mockReturnValue(new Promise(resolve => { restore = resolve; }));
  const { result, unmount } = renderHook(useAuth);
  const emit = auth.onAuthStateChange.mock.calls[0][0];
  const old = { user: { id: 'old' } };
  act(() => emit('SIGNED_IN', old));
  expect(result.current.user?.id).toBe('old');
  act(() => emit('SIGNED_OUT', null));
  await act(async () => restore({ data: { session: old } }));
  expect(result.current.isAuthenticated).toBe(false);
  expect(result.current.session).toBeNull();
  expect(result.current.loading).toBe(false);
  unmount();
  expect(auth.unsubscribe).toHaveBeenCalledOnce();
});

it('ends loading safely when session restoration fails', async () => {
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: auth } });
  auth.getSession.mockRejectedValue(new Error('offline'));
  const { result } = renderHook(useAuth);
  await act(async () => {});
  expect(result.current.loading).toBe(false);
  expect(result.current.isAuthenticated).toBe(false);
});
