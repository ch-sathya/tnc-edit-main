import { remember } from '@/lib/reading';
import { useEffect, useSyncExternalStore } from 'react';

export type Reading = {
  saved: string[];
  history: string[];
  hidden: string[];
  trackHistory: boolean;
  sources: string[];
  muted: string[];
  keywords: string[];
  interests: string[];
  personalized: boolean;
  compact: boolean;
  recent: string[];
};
const defaults: Reading = {
  saved: [],
  history: [],
  hidden: [],
  trackHistory: false,
  sources: [],
  muted: [],
  keywords: [],
  interests: [],
  personalized: true,
  compact: false,
  recent: [],
};
const key = (id: string) => 'tnc:reading:v1:' + id;
function read(id: string) {
  try {
    return localStorage.getItem(key(id)) || '';
  } catch {
    return '';
  }
}
function parse(raw: string): Reading {
  try {
    const value = JSON.parse(raw);
    const result = { ...defaults };
    for (const field of [
      'saved',
      'history',
      'hidden',
      'sources',
      'muted',
      'keywords',
      'interests',
      'recent',
    ] as const) {
      if (Array.isArray(value[field]))
        result[field] = value[field].filter(
          (item: unknown) => typeof item === 'string',
        );
    }
    return {
      ...result,
      trackHistory: value.trackHistory === true,
      personalized: value.personalized !== false,
      compact: value.compact === true,
    };
  } catch {
    return defaults;
  }
}
function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener('tnc-reading', listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener('tnc-reading', listener);
  };
}
function write(id: string, change: Partial<Reading>) {
  if (!id) return;
  try {
    localStorage.setItem(
      key(id),
      JSON.stringify({ ...parse(read(id)), ...change }),
    );
    window.dispatchEvent(new Event('tnc-reading'));
  } catch {
    return false;
  }
}
export function rememberWorkspace(id: string, path: string) {
  write(id, {
    recent: [
      path,
      ...parse(read(id)).recent.filter((item) => item !== path),
    ].slice(0, 20),
  });
}
export function useReading(id = '') {
  const prefs = parse(useSyncExternalStore(subscribe, () => read(id)));
  const update = (patch: Partial<Reading>) => write(id, patch);
  const toggle = (
    field:
      | 'saved'
      | 'hidden'
      | 'history'
      | 'sources'
      | 'muted'
      | 'keywords'
      | 'interests',
    value: string,
  ) => {
    const list = prefs[field];
    return update({
      [field]: list.includes(value)
        ? list.filter((item) => item !== value)
        : [value, ...list],
    });
  };
  return { prefs, update, toggle };
}

export function useRecordView(id: string | undefined, url: string) {
  useEffect(() => {
    if (!id) return;
    const prefs = parse(read(id));
    if (prefs.trackHistory && prefs.history[0] !== url)
      write(id, { history: remember(prefs.history, url) });
  }, [id, url]);
}
