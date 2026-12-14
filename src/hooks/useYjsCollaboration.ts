import { saveRoomSnapshot } from '@/lib/roomSnapshot';
import { seedDocument } from '@/lib/seedDocument';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { Awareness, encodeAwarenessUpdate, applyAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { MonacoBinding } from 'y-monaco';
import type * as Monaco from 'monaco-editor';
import { supabase } from '@/integrations/supabase/client';
import { fromBase64, getUserColor, toBase64 } from '@/lib/collab-encoding';

export type SyncStatus = 'connecting' | 'synced' | 'saving' | 'saved' | 'offline' | 'error' | 'conflict';

interface Params {
  roomId?: string;
  fileId?: string;
  /** Content stored in the database; only used to seed an empty document. */
  initialContent: string;
  editor: Monaco.editor.IStandaloneCodeEditor | null;
  userId?: string;
  userName: string;
  /** Set false for read-only participants. */
  canEdit?: boolean;
  accessSignal?: AbortSignal;
}

interface Peer {
  id: string;
  name: string;
  color: string;
}

const SEED_GRACE_MS = 700;
const PERSIST_DEBOUNCE_MS = 1200;

/**
 * Conflict-safe collaborative editing for a single file.
 *
 * A Yjs document is replicated over a Supabase broadcast channel, so concurrent
 * edits merge instead of overwriting each other (the previous implementation
 * pushed whole-file snapshots, which was last-write-wins). The database keeps a
 * debounced snapshot purely for durability/recovery.
 */
export const useYjsCollaboration = ({
  roomId,
  fileId,
  initialContent,
  editor,
  userId,
  userName,
  canEdit = true,
  accessSignal,
}: Params) => {
  const [status, setStatus] = useState<SyncStatus>('connecting');
  const [peers, setPeers] = useState<Peer[]>([]);
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);

  const docRef = useRef<Y.Doc | null>(null);
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef<() => Promise<boolean>>();
  const save = useCallback(() => saveRef.current?.() ?? Promise.resolve(false), []);

  useEffect(() => {
    if (!roomId || !fileId || !editor || !userId) return;
    const model = editor.getModel();
    if (!model) return;

    let disposed = false;
    let disconnected = false;
    const unavailable = () => disposed || accessSignal?.aborted;
    let base = initialContent;
    let dirty = false;
    let revision = 0;
    let ready = false;
    setHasUnsyncedChanges(false);
    setStatus('connecting');
    const doc = new Y.Doc();
    docRef.current = doc;
    const yText = doc.getText('monaco');
    const awareness = new Awareness(doc);
    awareness.setLocalStateField('user', {
      name: userName,
      color: getUserColor(userId),
      id: userId,
    });

    const channel = supabase.channel(`yjs:${roomId}:${fileId}`, {
      config: { broadcast: { self: false } },
    });

    const send = (event: string, payload: Record<string, unknown>) => {
      if (unavailable() || disconnected) return;
      channel.send({ type: 'broadcast', event, payload }).then(result => {
        if (!unavailable() && result !== 'ok') setStatus('offline');
      }).catch(() => {
        if (!unavailable()) setStatus('offline');
      });
    };

    // ── Document replication ───────────────────────────────
    const onDocUpdate = (update: Uint8Array, origin: unknown) => {
      if (unavailable()) return;
      if (origin === 'remote' && !dirty) {
        // A clean peer may later edit the text it just received.
        base = yText.toString();
      }
      if (origin === 'remote' && dirty) {
        // A pending save no longer covers the full text after a peer edit.
        revision++;
        schedulePersist();
      }
      if (origin !== 'remote' && origin !== 'seed' && canEdit) {
        dirty = true;
        revision++;
        send('doc-update', { update: toBase64(update) });
        setHasUnsyncedChanges(true);
        schedulePersist();
      }
    };
    doc.on('update', onDocUpdate);

    const onAwarenessUpdate = (
      { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown,
    ) => {
      const changed = [...added, ...updated, ...removed];
      if (origin !== 'remote') {
        send('awareness', { update: toBase64(encodeAwarenessUpdate(awareness, changed)) });
      }
      const states = Array.from(awareness.getStates().entries())
        .filter(([clientId]) => clientId !== doc.clientID)
        .map(([clientId, state]) => {
          const user = (state as { user?: Peer }).user;
          return {
            id: user?.id ?? String(clientId),
            name: user?.name ?? 'Collaborator',
            color: user?.color ?? '#888888',
          };
        });
      setPeers(states);
    };
    awareness.on('update', onAwarenessUpdate);

    // ── Persistence (debounced snapshot for recovery) ──────
    let pending = Promise.resolve(true);
    const persistNow = () => {
      if (!canEdit || !ready || disconnected || accessSignal?.aborted) return Promise.resolve(false);
      if (persistTimer.current) clearTimeout(persistTimer.current);
      const content = yText.toString();
      const snapshot = revision;
      if (!disposed) setStatus('saving');
      pending = pending.then(async () => {
        if (accessSignal?.aborted || disconnected) return false;
        const result = await saveRoomSnapshot({ roomId, fileId, base, content, signal: accessSignal });
        if (result === 'conflict') {
          if (!unavailable()) setStatus('conflict');
          return false;
        }
        base = content;
        if (!unavailable() && !disconnected && snapshot === revision) {
          dirty = false;
          setHasUnsyncedChanges(false);
          setStatus('saved');
          return true;
        }
        return false;
      }).catch(() => {
        if (!unavailable() && !disconnected) setStatus('error');
        return false;
      });
      return pending;
    };
    saveRef.current = persistNow;
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);

    function schedulePersist() {
      if (!canEdit || unavailable() || disconnected) return;
      if (persistTimer.current) clearTimeout(persistTimer.current);
      persistTimer.current = setTimeout(() => {
        void persistNow();
      }, PERSIST_DEBOUNCE_MS);
    }

    // ── Channel wiring ─────────────────────────────────────
    const enableEditing = () => {
      ready = true;
      editor.updateOptions({ readOnly: !canEdit });
    };

    const receive = (handler: (message: Record<string, string>) => void) =>
      ({ payload }: { payload: unknown }) => {
        if (unavailable() || disconnected || !payload || typeof payload !== 'object') return;
        try {
          handler(payload as Record<string, string>);
        } catch {
          // A malformed peer event must not break the editor or log private text.
          setStatus('error');
        }
      };

    channel
      .on('broadcast', { event: 'doc-update' }, receive(({ update }) => {
        if (update) Y.applyUpdate(doc, fromBase64(update), 'remote');
      }))
      .on('broadcast', { event: 'awareness' }, receive(({ update }) => {
        if (update) applyAwarenessUpdate(awareness, fromBase64(update), 'remote');
      }))
      .on('broadcast', { event: 'sync-request' }, receive(({ stateVector, requester }) => {
        if (!ready || !stateVector) return;
        const diff = Y.encodeStateAsUpdate(doc, fromBase64(stateVector));
        send('sync-response', {
          update: toBase64(diff), requester,
          stateVector: toBase64(Y.encodeStateVector(doc)),
        });
      }))
      .on('broadcast', { event: 'sync-response' }, receive(({ update, requester, stateVector }) => {
        if (!update || (requester && requester !== String(doc.clientID))) return;
        Y.applyUpdate(doc, fromBase64(update), 'remote');
        // Return edits made during the disconnect, including deletion markers.
        if (canEdit && stateVector && ready) {
          const missing = Y.encodeStateAsUpdate(doc, fromBase64(stateVector));
          send('doc-update', { update: toBase64(missing) });
        }
        enableEditing();
        if (dirty) schedulePersist();
        setStatus('synced');
      }))
      .subscribe((state) => {
        if (unavailable()) return;
        if (state === 'SUBSCRIBED') {
          disconnected = false;
          // A solo editor has no peer to send a sync response.
          if (dirty) schedulePersist();
          setStatus('synced');
          send('sync-request', {
            stateVector: toBase64(Y.encodeStateVector(doc)), requester: String(doc.clientID),
          });
          send('awareness', {
            update: toBase64(encodeAwarenessUpdate(awareness, [doc.clientID])),
          });
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
          disconnected = true;
          setStatus('offline');
        }
      });

    // Seed the document from the stored snapshot only when nobody else has state.
    const seedTimer = setTimeout(() => {
      if (unavailable()) return;
      if (ready) return;
      if (yText.length === 0 && initialContent.length > 0) {
        seedDocument(doc, initialContent);
      }
      enableEditing();
    }, SEED_GRACE_MS);

    const binding = new MonacoBinding(yText, model, new Set([editor]), awareness);
    editor.updateOptions({ readOnly: true });

    return () => {
      disposed = true;
      clearTimeout(seedTimer);
      if (persistTimer.current) clearTimeout(persistTimer.current);
      window.removeEventListener('beforeunload', warn);
      saveRef.current = undefined;
      // Never write an uninitialized model during a fast file switch.
      if (dirty) void persistNow();
      awareness.off('update', onAwarenessUpdate);
      doc.off('update', onDocUpdate);
      removeAwarenessStates(awareness, [doc.clientID], 'unmount');
      binding.destroy();
      awareness.destroy();
      supabase.removeChannel(channel);
      doc.destroy();
      docRef.current = null;
      setPeers([]);
    };
    // `initialContent` intentionally excluded: it only seeds a brand-new document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, fileId, editor, userId, userName, canEdit, accessSignal]);

  return { status, peers, hasUnsyncedChanges, save };
};
