import { supabase } from '@/integrations/supabase/client';

interface Snapshot {
  roomId: string;
  fileId: string;
  base: string;
  content: string;
  signal?: AbortSignal;
}

/** Compare text locally so private file contents never appear in request URLs. */
export async function saveRoomSnapshot({ roomId, fileId, base, content, signal }: Snapshot) {
  signal?.throwIfAborted();
  const read = supabase.from('collaboration_files').select('content, updated_at')
    .eq('id', fileId).eq('room_id', roomId);
  if (signal) read.abortSignal(signal);
  const { data, error } = await read.maybeSingle();
  signal?.throwIfAborted();
  if (error || !data?.updated_at) throw new Error('Snapshot unavailable');

  const current = data.content ?? '';
  if (current === content) return 'saved';
  if (current !== base) return 'conflict';

  // The existing table trigger updates updated_at on every write. Concurrent
  // changes between the read and update invalidate this exact row match.
  const write = supabase.from('collaboration_files').update({ content })
    .eq('id', fileId).eq('room_id', roomId).eq('updated_at', data.updated_at)
    .select('id');
  if (signal) write.abortSignal(signal);
  const result = await write.maybeSingle();
  signal?.throwIfAborted();
  if (result.error) throw new Error('Snapshot save failed');
  return result.data?.id === fileId ? 'saved' : 'conflict';
}
