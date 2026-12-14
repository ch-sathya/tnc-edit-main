import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Text } from 'yjs';
import type { editor } from 'monaco-editor';
import { useYjsCollaboration } from '../useYjsCollaboration';

const db = vi.hoisted(() => ({
  channel: vi.fn(), removeChannel: vi.fn(), from: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));
vi.mock('y-monaco', () => ({
  MonacoBinding: class {
    constructor(text: Text, model: { text: Text }) { model.text = text; }
    destroy() {}
  },
}));

type Message = { event: string; payload: Record<string, string> };
class Channel {
  handlers = new Map<string, (message: Message) => void>();
  state!: (status: string) => void;
  online = true;
  on(_: string, { event }: Message, callback: (message: Message) => void) {
    this.handlers.set(event, callback);
    return this;
  }
  subscribe(callback: (status: string) => void) {
    this.state = callback;
    callback('SUBSCRIBED');
    return this;
  }
  async send(message: Message) {
    for (const channel of channels) {
      if (channel !== this && channel.online) channel.handlers.get(message.event)?.(message);
    }
    return 'ok';
  }
  connect(online: boolean) {
    this.online = online;
    this.state(online ? 'SUBSCRIBED' : 'CHANNEL_ERROR');
  }
}

const channels = new Set<Channel>();
function peer(id: string, canEdit = true) {
  const channel = new Channel();
  channels.add(channel);
  db.channel.mockReturnValueOnce(channel);
  const model = {} as { text: Text };
  const controller = new AbortController();
  const instance = { getModel: () => model, updateOptions: vi.fn() };
  const view = renderHook(() => useYjsCollaboration({
    roomId: 'room', fileId: 'file', userId: id, userName: id, initialContent: 'base',
    editor: instance as unknown as editor.IStandaloneCodeEditor, canEdit,
    accessSignal: controller.signal,
  }));
  return { ...view, channel, model, controller, instance };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  let reading = false;
  db.select.mockImplementation((fields: string) => {
    reading = fields.includes('updated_at');
    return db;
  });
  db.maybeSingle.mockImplementation(async () => ({
    error: null, data: reading ? { content: 'base', updated_at: 't0' } : { id: 'file' },
  }));
  db.removeChannel.mockImplementation(channel => channels.delete(channel));
});
afterEach(() => {
  channels.clear();
  vi.useRealTimers();
});

it('merges edits and deletions in both directions after isolation and persists the merged snapshot', async () => {
  const a = peer('a');
  const b = peer('b');
  act(() => vi.advanceTimersByTime(750));
  act(() => {
    b.channel.connect(false);
    b.model.text.delete(0, 1);
    b.model.text.insert(0, 'B');
    a.model.text.insert(4, 'A');
  });
  expect(b.result.current.status).toBe('offline');
  expect(await b.result.current.save()).toBe(false);
  expect(db.update).not.toHaveBeenCalled();
  act(() => b.channel.connect(true));
  expect(a.model.text.toString()).toBe('BaseA');
  expect(b.model.text.toString()).toBe('BaseA');
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(db.update).toHaveBeenCalledTimes(2);
  for (const [row] of db.update.mock.calls) expect(row.content).toBe('BaseA');
  expect(b.result.current.hasUnsyncedChanges).toBe(false);
});

it('does not let a stale save clear newer edits and permits retry after a rejection', async () => {
  const a = peer('a');
  act(() => vi.advanceTimersByTime(750));
  let finish!: (row: unknown) => void;
  db.maybeSingle.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  let saving!: Promise<boolean>;
  await act(async () => {
    a.model.text.insert(4, '1');
    saving = a.result.current.save();
    await Promise.resolve();
    a.model.text.insert(5, '2');
  });
  await act(async () => { finish({ error: null, data: { content: 'base', updated_at: 't0' } }); expect(await saving).toBe(false); });
  expect(a.result.current.hasUnsyncedChanges).toBe(true);
  db.maybeSingle.mockResolvedValueOnce({ error: new Error('denied') });
  await act(async () => { expect(await a.result.current.save()).toBe(false); });
  expect(a.result.current.hasUnsyncedChanges).toBe(true);
  db.maybeSingle.mockResolvedValueOnce({ data: { content: 'base1', updated_at: 't1' } });
  await act(async () => { expect(await a.result.current.save()).toBe(true); });
  expect(db.update).toHaveBeenLastCalledWith(expect.objectContaining({ content: 'base12' }));
  expect(a.result.current.hasUnsyncedChanges).toBe(false);
});

it('cancels queued and cleanup writes after membership is revoked', async () => {
  const a = peer('a');
  act(() => vi.advanceTimersByTime(750));
  await act(async () => {
    a.model.text.insert(0, 'edit');
    const queued = a.result.current.save();
    a.controller.abort();
    expect(await queued).toBe(false);
  });
  a.unmount();
  expect(db.update).not.toHaveBeenCalled();
});

it('keeps read-only clients locked and never saves their snapshots', async () => {
  const a = peer('a', false);
  act(() => vi.advanceTimersByTime(750));
  expect(a.instance.updateOptions).toHaveBeenLastCalledWith({ readOnly: true });
  expect(await a.result.current.save()).toBe(false);
  expect(db.update).not.toHaveBeenCalled();
});

it('resumes a pending solo save when the channel returns without a peer response', async () => {
  const a = peer('a');
  act(() => vi.advanceTimersByTime(750));
  act(() => {
    a.channel.connect(false);
    a.model.text.insert(4, ' solo');
  });
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(db.update).not.toHaveBeenCalled();
  act(() => a.channel.connect(true));
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(db.update).toHaveBeenCalledOnce();
  expect(a.result.current.hasUnsyncedChanges).toBe(false);
});

it('preserves both versions when another editor saved during a partition', async () => {
  const a = peer('a');
  act(() => vi.advanceTimersByTime(750));
  act(() => a.model.text.insert(4, ' local'));
  db.maybeSingle.mockResolvedValue({ data: { content: 'newer remote', updated_at: 't1' } });
  await act(async () => { expect(await a.result.current.save()).toBe(false); });
  expect(db.update).not.toHaveBeenCalled();
  expect(a.model.text.toString()).toBe('base local');
  expect(a.result.current.status).toBe('conflict');
  expect(a.result.current.hasUnsyncedChanges).toBe(true);
  a.controller.abort();
});

it('detects a lost update race and accepts an identical peer save without another write', async () => {
  const a = peer('a');
  act(() => vi.advanceTimersByTime(750));
  act(() => a.model.text.insert(4, '1'));
  db.maybeSingle.mockResolvedValueOnce({ data: { content: 'base', updated_at: 't1' } })
    .mockResolvedValueOnce({ data: null, error: null });
  await act(async () => { expect(await a.result.current.save()).toBe(false); });
  expect(db.eq).toHaveBeenCalledWith('updated_at', 't1');
  expect(db.eq).toHaveBeenCalledWith('room_id', 'room');
  expect(db.eq).toHaveBeenCalledWith('id', 'file');
  expect(a.result.current.status).toBe('conflict');
  db.maybeSingle.mockResolvedValueOnce({ data: { content: 'base1', updated_at: 't2' } });
  await act(async () => { expect(await a.result.current.save()).toBe(true); });
  expect(db.update).toHaveBeenCalledOnce();
  expect(a.result.current.hasUnsyncedChanges).toBe(false);
});

it('converges after alternating disconnects and duplicate reconnect events', () => {
  const a = peer('a');
  const b = peer('b');
  act(() => vi.advanceTimersByTime(750));
  for (const [offline, online] of [[a, b], [b, a]]) {
    act(() => {
      offline.channel.connect(false);
      offline.model.text.insert(0, '<');
      online.model.text.insert(online.model.text.length, '>');
      offline.channel.connect(true);
      offline.channel.connect(true);
    });
    expect(a.model.text.toString()).toBe(b.model.text.toString());
  }
  expect(a.model.text.toString()).toBe('<<base>>');
});
