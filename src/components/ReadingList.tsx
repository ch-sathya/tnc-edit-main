import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, History, EyeOff } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useReading } from '@/hooks/useReading';
import { parseItem, type LibraryMode } from '@/lib/reading';
import { Button } from '@/components/ui/button';

const fields = {
  Saved: 'saved',
  History: 'history',
  Hidden: 'hidden',
} as const;
const icons = { Saved: Bookmark, History, Hidden: EyeOff };
const size = 12;
export default function ReadingList({
  id,
  mode,
  scope,
}: {
  id: string;
  mode: LibraryMode;
  scope: 'all' | 'news' | 'community';
}) {
  const { prefs, toggle, update } = useReading(id);
  const field = fields[mode];
  const Icon = icons[mode];
  const [index, setIndex] = useState(0);
  const urls = prefs[field]
    .map(parseItem)
    .filter(
      (item) =>
        item !== null &&
        (scope === 'all' || (scope === 'news') === (item.group === null)),
    );
  const page = Math.min(index, Math.max(0, Math.ceil(urls.length / size) - 1));
  const entries = urls.slice(page * size, (page + 1) * size);
  const [error, setError] = useState(false);
  const query = useQuery({
    queryKey: [
      'community-posts',
      'reading',
      id,
      field,
      entries.map((i) => i.url),
    ],
    enabled: !!id && !!entries.length,
    gcTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      const stories = entries.filter((i) => !i.group).map((i) => i.id);
      const posts = entries.filter((i) => i.group);
      const groups = [...new Set(posts.map((i) => i.group!))];
      const [news, communities, memberships] = await Promise.all([
        stories.length
          ? supabase
              .from('news')
              .select('id,title,source')
              .eq('published', true)
              .in('id', stories)
              .throwOnError()
          : null,
        groups.length
          ? supabase
              .from('community_groups')
              .select('id,name,is_private')
              .in('id', groups)
              .throwOnError()
          : null,
        groups.length
          ? supabase
              .from('group_memberships')
              .select('group_id')
              .eq('user_id', id)
              .in('group_id', groups)
              .throwOnError()
          : null,
      ]);
      const allowed = new Map(
        communities?.data
          .filter(
            (g) =>
              g.is_private === false ||
              memberships?.data.some((m) => m.group_id === g.id),
          )
          .map((g) => [g.id, g.name]),
      );
      const postIds = posts
        .filter((i) => allowed.has(i.group!))
        .map((i) => i.id);
      const rows = postIds.length
        ? (
            await supabase
              .from('community_posts')
              .select('id,group_id,title')
              .in('id', postIds)
              .in('group_id', [...allowed.keys()])
              .throwOnError()
          ).data
        : [];
      return entries.map((item) => {
        const post =
          item.group && allowed.has(item.group)
            ? rows.find((p) => p.id === item.id && p.group_id === item.group)
            : undefined;
        const story = item.group
          ? undefined
          : news?.data.find((n) => n.id === item.id);
        return {
          url: item.url,
          title: post?.title ?? story?.title,
          source: post ? allowed.get(post.group_id) : story?.source,
        };
      });
    },
  });
  const save = (result: unknown) => setError(result === false);
  return (
    <section aria-label={mode + ' items'} className="club-box">
      <div className="flex items-center gap-2 mb-3">
        <Icon size={18} />
        <h2 className="font-semibold">{mode}</h2>
        <span className="text-xs text-muted-foreground">
          {urls.length} on this device
        </span>
      </div>
      {mode === 'History' && (
        <div className="text-sm mb-3">
          <p>
            {prefs.trackHistory
              ? 'The last 100 posts and stories you open are recorded in this browser.'
              : 'Reading history is paused. Turn it on to remember the last 100 posts and stories in this browser.'}
          </p>
          <button
            className="underline py-2"
            onClick={() => save(update({ trackHistory: !prefs.trackHistory }))}
          >
            {prefs.trackHistory ? 'Pause history' : 'Enable history'}
          </button>
        </div>
      )}
      {error && (
        <p role="alert">
          Browser storage unavailable. Your change was not saved.
        </p>
      )}
      {!entries.length ? (
        <p className="text-sm text-muted-foreground">No items here yet.</p>
      ) : query.isError ? (
        <Button onClick={() => void query.refetch()}>
          Retry loading items
        </Button>
      ) : query.isFetching || !query.data ? (
        <div
          className="club-skeleton"
          role="status"
          aria-label="Loading reading list"
        />
      ) : (
        query.data.map((item) => (
          <article key={item.url} className="club-row flex-wrap">
            {item.title ? (
              <Link to={item.url} className="flex-1 min-w-32">
                <span className="block text-xs text-muted-foreground">
                  {item.source}
                </span>
                <strong>{item.title}</strong>
              </Link>
            ) : (
              <span>Unavailable or no longer accessible</span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => save(toggle(field, item.url))}
            >
              {mode === 'Hidden'
                ? 'Unhide'
                : mode === 'History'
                  ? 'Forget'
                  : 'Remove'}
            </Button>
          </article>
        ))
      )}
      {urls.length > size && (
        <div className="flex justify-between">
          <Button disabled={!page} onClick={() => setIndex(page - 1)}>
            Previous
          </Button>
          <Button
            disabled={(page + 1) * size >= urls.length}
            onClick={() => setIndex(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
