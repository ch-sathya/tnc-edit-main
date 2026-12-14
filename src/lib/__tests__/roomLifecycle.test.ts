import { expect, it, vi } from 'vitest';
import { validInvite, newInviteCode } from '../roomInvites';
import { summarizePresence } from '../roomPresence';

const invite = { invite_code: '00112233', expires_at: null, max_uses: null, used_count: 0 };

it('preserves existing unlimited links and rejects expired, malformed and exhausted links', () => {
  expect(validInvite(invite)).toBe(true);
  expect(validInvite({ ...invite, max_uses: 1, used_count: 1 })).toBe(false);
  expect(validInvite({ ...invite, expires_at: 'invalid' })).toBe(false);
  expect(validInvite({ ...invite, invite_code: '123' })).toBe(false);
  const dated = { ...invite, expires_at: new Date(1000).toISOString() };
  expect(validInvite(dated, 999)).toBe(true);
  expect(validInvite(dated, 1000)).toBe(false);
  expect(newInviteCode()).toMatch(/^\d{8}$/);
});

it('counts each member once and uses the roster name for typing indicators', () => {
  const roster = [
    { user_id: 'a' }, { user_id: 'b', profile: { display_name: 'Bee' } },
    { user_id: 'c' }, { user_id: 'd' },
  ];
  const entries = [
    { user_id: 'b', status: 'online', isTyping: true },
    { user_id: 'b', status: 'away' },
    { user_id: 'a', status: 'online', isTyping: true },
    { user_id: 'c', status: 'away' },
    { user_id: 'unknown', status: 'online', isTyping: true },
  ];
  for (const order of [entries, [...entries].reverse()]) {
    const result = summarizePresence(order, roster, 'a');
    expect(result).toMatchObject({ online: 2, away: 1, offline: 1, total: 4 });
    expect([...result.typing]).toEqual(['Bee']);
  }
  expect(summarizePresence([], roster).offline).toBe(4);
});

it('only creates an invitation for an owner and retries a unique-code collision', async () => {
  const { supabase } = await import('@/integrations/supabase/client');
  const { getRoomInvite } = await import('../roomInvites');
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data: [{ ...invite, max_uses: 0 }] }),
    insert: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValueOnce({ error: { code: '23505' } })
      .mockResolvedValueOnce({ data: invite }),
  };
  vi.mocked(supabase.from).mockReturnValue(query as unknown as ReturnType<typeof supabase.from>);
  expect(await getRoomInvite('room', 'guest', false)).toBeNull();
  expect(query.insert).not.toHaveBeenCalled();
  const before = Date.now();
  expect(await getRoomInvite('room', 'owner', true)).toEqual(invite);
  expect(query.insert).toHaveBeenCalledTimes(2);
  const row = query.insert.mock.calls[1][0];
  expect(row).toMatchObject({ created_by: 'owner', room_id: 'room' });
  expect(row.invite_code).toMatch(/^\d{8}$/);
  expect(Date.parse(row.expires_at)).toBeGreaterThanOrEqual(before + 86400000);
  expect(Date.parse(row.expires_at)).toBeLessThanOrEqual(Date.now() + 86400000);
});
