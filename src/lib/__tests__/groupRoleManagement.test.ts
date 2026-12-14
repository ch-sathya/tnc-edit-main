import { expect, it, vi } from 'vitest';
import { fetchGroupMembers } from '../groupRoleManagement';

const db = vi.hoisted(() => ({
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn(),
  in: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));

it('preserves membership order and roles when only some profiles are visible', async () => {
  const members = [
    { user_id: 'a', role: 'owner' },
    { user_id: 'b', role: 'member' },
  ];
  db.order.mockResolvedValueOnce({ data: members });
  db.in.mockResolvedValueOnce({ data: [{ user_id: 'b', username: 'second' }] });
  const result = await fetchGroupMembers('group');
  expect(db.eq).toHaveBeenCalledWith('group_id', 'group');
  expect(db.in).toHaveBeenCalledWith('user_id', ['a', 'b']);
  expect(result[0]).toEqual({ ...members[0], user_profile: undefined });
  expect(result[1].user_profile?.username).toBe('second');
});

it('stops before profile lookup when membership access is denied', async () => {
  db.in.mockClear();
  db.order.mockResolvedValueOnce({ error: { message: 'denied' } });
  await expect(fetchGroupMembers('closed')).rejects.toMatchObject({ code: 'FETCH_MEMBERS_ERROR' });
  expect(db.in).not.toHaveBeenCalled();
});
