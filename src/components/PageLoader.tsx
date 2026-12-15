import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';

const areas: Record<string, string> = {
  home: 'Home',
  news: 'News',
  community: 'Community',
  settings: 'Settings',
  auth: 'Sign in',
  collaborate: 'Collaboration',
  editor: 'Editor',
  github: 'GitHub',
  projects: 'Showcase',
  portfolio: 'Portfolio',
  notifications: 'Notifications',
  connections: 'Connections',
  'reset-password': 'Account recovery',
  'setup-username': 'Your profile',
};

export function FeedPlaceholder({
  label = 'Loading feed',
  count = 3,
}: {
  label?: string;
  count?: number;
}) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="border-t py-5 px-2 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Skeleton className="rounded-full h-6 w-6" />
            <Skeleton className="h-2.5 w-1/4" />
          </div>
          <Skeleton className={i % 2 ? 'h-4 w-2/3' : 'h-4 w-5/6'} />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/5" />
          <div className="flex gap-2 pt-1">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="rounded-full h-6 w-16" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Workspace() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-[40px_minmax(0,1fr)] sm:grid-cols-[48px_210px_minmax(0,1fr)] h-[calc(100dvh-4rem)]"
    >
      <div className="border-r flex flex-col items-center py-5 gap-6">
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="h-5 w-5" />
        ))}
      </div>
      <div className="hidden sm:block p-4 space-y-5 border-r">
        {[75, 50, 60, 38, 65].map((n) => (
          <Skeleton key={n} className="h-3" style={{ width: n + '%' }} />
        ))}
      </div>
      <div>
        <div className="border-b p-3">
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="p-6 space-y-4">
          {[48, 30, 0, 40, 54, 29, 60, 20, 0, 39, 32, 28].map((n, i) => (
            <Skeleton
              key={i}
              className="h-2.5"
              style={{ width: n + '%', marginLeft: i % 4 === 0 ? 0 : '6%' }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PageLoader({ session = false }: { session?: boolean }) {
  const { pathname } = useLocation();
  const [, path, detail] = pathname.split('/');
  const editor =
    path === 'editor' ||
    path === 'github' ||
    (path === 'collaborate' && detail && detail !== 'join');
  const account = ['auth', 'setup-username', 'reset-password'].includes(path);
  const area =
    editor && path === 'collaborate' ? 'Room' : areas[path] || 'page';
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="tnc-loader min-h-screen bg-background">
      <div aria-hidden="true" className="tnc-progress" />
      <div className="flex items-center justify-between gap-3 border-b h-16 px-4 sm:px-7">
        <div role="status" className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          <span className="font-semibold tracking-tight text-lg whitespace-nowrap">
            The Night Club
          </span>
          <span className="sr-only">
            {session ? 'Checking your session' : 'Loading ' + area}
          </span>
        </div>
        <span aria-hidden="true" className="club-label truncate">
          {area}
        </span>
      </div>
      {slow && (
        <div role="status" className="p-3 text-sm text-center bg-muted">
          This is taking longer than usual.{' '}
          <button
            className="underline"
            onClick={() => window.location.reload()}
          >
            Reload page
          </button>
        </div>
      )}
      {editor ? (
        <Workspace />
      ) : account ? (
        <div
          className="max-w-sm mx-auto mt-[12vh] p-6 space-y-5"
          aria-hidden="true"
        >
          <Skeleton className="w-2/3 h-8" />
          <Skeleton className="w-full h-4" />
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-11" />
          ))}
        </div>
      ) : (
        <div className="club-main" aria-hidden="true">
          <Skeleton className="h-3 w-28 mb-3" />
          <Skeleton className="h-8 w-2/3 max-w-sm mb-8" />
          {path === 'home' && (
            <div className="grid gap-3 sm:grid-cols-3 mb-7">
              {[1, 2, 3].map((n) => (
                <Skeleton key={n} className="h-24 rounded-2xl" />
              ))}
            </div>
          )}
          <div className="club-grid">
            <FeedPlaceholder />
            <div className="hidden min-[960px]:block space-y-4">
              <Skeleton className="h-44 rounded-2xl" />
              <Skeleton className="h-32 rounded-2xl" />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
