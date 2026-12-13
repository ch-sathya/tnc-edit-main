// Each file has its own debounce timer. Writes for one file finish in order.
export function fileSaves(delay = 2000) {
  const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>();
  const writes = new Map<string, Promise<void>>();
  function cancel(id: string) {
    clearTimeout(pending.get(id)?.timer);
    pending.delete(id);
  }
  function write(id: string, save: () => Promise<void>) {
    cancel(id);
    const next = (writes.get(id) ?? Promise.resolve()).then(save, save).finally(() => {
      if (writes.get(id) === next) writes.delete(id);
    });
    writes.set(id, next);
    return next;
  }
  function schedule(id: string, save: () => Promise<void>) {
    cancel(id);
    const run = () => { void write(id, save); };
    pending.set(id, { run, timer: setTimeout(run, delay) });
  }
  return {
    write, schedule, cancel,
    busy: (id: string) => writes.has(id),
    flush: () => { for (const item of pending.values()) item.run(); },
  };
}
