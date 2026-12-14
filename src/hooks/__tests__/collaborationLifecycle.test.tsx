import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Text } from 'yjs';
import type { editor } from 'monaco-editor';
import { useYjsCollaboration } from '../useYjsCollaboration';

const db = vi.hoisted(() => ({
  channel: vi.fn(), removeChannel: vi.fn(), from: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(),
  single: vi.fn(),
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
  db.single.mockResolvedValue({ error: null });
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
  db.single.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  let saving!: Promise<boolean>;
  await act(async () => {
    a.model.text.insert(4, '1');
    saving = a.result.current.save();
    await Promise.resolve();
    a.model.text.insert(5, '2');
  });
  await act(async () => { finish({ error: null }); await saving; });
  expect(a.result.current.hasUnsyncedChanges).toBe(true);
  db.single.mockResolvedValueOnce({ error: new Error('denied') });
  await act(async () => { expect(await a.result.current.save()).toBe(false); });
  expect(a.result.current.hasUnsyncedChanges).toBe(true);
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
