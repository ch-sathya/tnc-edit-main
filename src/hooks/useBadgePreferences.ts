import { useSyncExternalStore } from 'react';
import { useToast } from '@/hooks/use-toast';

const changed = 'tnc-badge-change';
const types = ['message', 'room_invite'] as const;
type Category = typeof types[number];

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(changed, listener);
  };
}

export function useBadgePreferences(owner?: string) {
  const { toast } = useToast();
  const key = 'tnc:muted-badges:' + owner;
  const snapshot = () => {
    try {
      return owner ? localStorage.getItem(key) ?? '' : '';
    } catch {
      return '';
    }
  };
  const muted = useSyncExternalStore(subscribe, snapshot).split(',');
  const enabled = (type: string) => !muted.includes(type);
  const setEnabled = (category: Category, checked: boolean) => {
    if (!owner) return;
    try {
      const current = snapshot().split(',');
      const next = types.filter(type => type === category ? !checked : current.includes(type));
      if (next.length) localStorage.setItem(key, next.join(','));
      else localStorage.removeItem(key);
      window.dispatchEvent(new Event(changed));
    } catch {
      toast({ title: 'Could not save preferences in this browser.', variant: 'destructive' });
    }
  };
  return { enabled, setEnabled };
}
