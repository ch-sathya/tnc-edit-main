import { supabase } from '@/integrations/supabase/client';

interface Invite {
  invite_code: string;
  expires_at: string | null;
  used_count: number | null;
  max_uses: number | null;
}

export const validInvite = (row: Invite, now = Date.now()) =>
  /^\d{8}$/.test(row.invite_code) &&
  (row.expires_at === null || Date.parse(row.expires_at) > now) &&
  (row.max_uses === null || (row.used_count ?? 0) < row.max_uses);

export function newInviteCode() {
  // Discard partial groups of ten to keep the digits uniformly distributed.
  let digits = '';
  while (digits.length < 8) {
    for (const value of crypto.getRandomValues(new Uint8Array(16))) {
      if (value < 250) digits += String(value % 10);
      if (digits.length === 8) break;
    }
  }
  return digits;
}

const fields = 'invite_code, expires_at, used_count, max_uses';
export async function getRoomInvite(roomId: string, actor: string, owner: boolean) {
  const { data, error } = await supabase.from('room_invitations')
    .select(fields).eq('room_id', roomId).order('created_at', { ascending: false });
  if (error) throw error;
  const usable = data.find(row => validInvite(row));
  if (usable) return usable;
  if (!owner) return null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await supabase.from('room_invitations').insert({
      room_id: roomId, created_by: actor, invite_code: newInviteCode(),
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }).select(fields).single();
    if (result.error?.code === '23505') continue;
    if (result.error || !result.data || !validInvite(result.data)) break;
    return result.data;
  }
  throw new Error('Invite unavailable');
}
