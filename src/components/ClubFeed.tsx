import {FeedPlaceholder} from './PageLoader';
import { allowedStory, follows } from '@/lib/newsDiscovery';
import ReadingActions from '@/components/ReadingActions';
import ReadingList from '@/components/ReadingList';
import { isLibrary, libraryModes } from '@/lib/reading';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, MessageCircle, Newspaper, Share2, Flame, Clock, ChartNoAxesColumn, TrendingUp } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useReading } from '@/hooks/useReading';
import { useVote } from '@/hooks/useCommunityPosts';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { engagement } from '@/lib/feed';
import { useToast } from '@/hooks/use-toast';

import { useGroupsForFeed } from '@/hooks/useGroupsForFeed';
export function ClubFeed({
  id,
  community = false,
}: {
  id: string;
  community?: boolean;
}) {
  const vote = useVote();
  const groups = useGroupsForFeed(id);
  const { prefs } = useReading(id);
  const { toast } = useToast();
  const [filter, setFilter] = useState(community ? 'Hot' : 'For you');
  const [limit, setLimit] = useState(8);
  const [search, setSearch] = useState('');
  const [days, setDays] = useState(0);
  const term = search.trim().toLowerCase();
  const icons = { Hot: Flame, New: Clock, Top: ChartNoAxesColumn, Rising: TrendingUp };
  const ids = groups.data?.map((g) => g.id) ?? [];
  const posts = useQuery({
    queryKey: ['community-posts', 'aggregate', id, ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from('community_posts')
        .select(
          'id,title,content,created_at,group_id,upvotes,downvotes,comment_count',
        )
        .in('group_id', ids)
        .order('created_at', { ascending: false })
        .limit(100)
        .throwOnError();
      const votes =
        id && data.length
          ? (
              await supabase
                .from('post_votes')
                .select('post_id,vote_type')
                .eq('user_id', id)
                .in(
                  'post_id',
                  data.map((p) => p.id),
                )
                .throwOnError()
            ).data
          : [];
      return data.map((p) => ({
        ...p,
        vote: votes.find((v) => v.post_id === p.id)?.vote_type,
      }));
    },
  });
  const news = useQuery({
    queryKey: ['home-news', id],
    enabled: !community,
    queryFn: async () =>
      (
        await supabase
          .from('news')
          .select('id,title,excerpt,category,created_at,source,tags')
          .eq('published', true)
          .order('created_at', { ascending: false })
          .limit(40)
          .throwOnError()
      ).data,
  });
  const now = Date.now();
  const items = [
    ...(posts.data ?? []).map((p) => {
      const group = groups.data?.find((g) => g.id === p.group_id);
      return {
        post: p,
        label: group?.name,
        title: p.title,
        text: p.content,
        date: p.created_at,
        following: group?.joined,
        url: '/community?group=' + p.group_id + '&post=' + p.id,
        rank: engagement(p, filter.toLowerCase(), now),
      };
    }),
    ...(news.data ?? [])
      .map((n) => ({
        ...n,
        summary: n.excerpt,
        author: n.source || 'The Night Club',
      }))
      .filter((n) => allowedStory(n, prefs))
      .map((n) => ({
        post: null,
        label: n.source || n.category,
        title: n.title,
        text: n.excerpt,
        date: n.created_at,
        following: follows(n, prefs),
        url: '/news/' + n.id,
        rank: 0,
      })),
  ].filter(
    (i) =>
      (!term || [i.label, i.title, i.text].join(' ').toLowerCase().includes(term)) &&
      (!days || Date.parse(i.date) >= now - days * 86400000) &&
      !prefs.hidden.includes(i.url) && (filter !== 'Following' || i.following),
  );
  const priority = (i: (typeof items)[number]) =>
    filter === 'For you' && prefs.personalized && i.following ? 1 : 0;
  items.sort((a, b) =>
    community && ['Hot', 'Top', 'Rising'].includes(filter)
      ? b.rank - a.rank
      : priority(b) - priority(a) || Date.parse(b.date) - Date.parse(a.date),
  );
  const queries = [groups, posts, news];
  const loading = queries.some((q) => q.isLoading);
  const failed = queries.filter((q) => q.isError);
  return (
    <section className="min-w-0" aria-label="Activity feed">
       {community && !isLibrary(filter) && (
        <div className="flex items-center gap-2 mb-3">
          <label className="flex flex-1 min-w-0 items-center gap-2 rounded-full bg-muted/60 border px-4 h-11 focus-within:ring-2 ring-ring">
            <Search size={17} />
            <input className="min-w-0 w-full bg-transparent text-sm outline-none" type="search"
              aria-label="Search recent discussions" placeholder="Find posts"
              value={search} onChange={e => { setSearch(e.target.value); setLimit(8); }} />
          </label>
          <select aria-label="Discussion age" className="rounded-full bg-card border px-3 h-11 text-sm"
            value={days} onChange={e => { setDays(Number(e.target.value)); setLimit(8); }}>
            <option value="0">Any time</option><option value="1">24 hours</option>
            <option value="7">Past week</option><option value="30">Past month</option>
          </select>
        </div>
      )}
      <div className="club-tabs flex-wrap">
        {[
          ...(community
            ? ['Hot', 'New', 'Top', 'Rising']
            : ['For you', 'Latest']),
          ...(id ? ['Following', ...libraryModes] : []),
        ].map((f) => {
          const Icon = icons[f as keyof typeof icons];
          return (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              setLimit(8);
            }}
          >
            {Icon && <Icon className="hidden sm:block" size={15} />}{f}
          </button>
        ); })}
      </div>
      {id && isLibrary(filter) ? (
        <ReadingList
          key={id + filter}
          id={id}
          mode={filter}
          scope={community ? 'community' : 'all'}
        />
      ) : (
        <>
          {failed.length > 0 && (
            <button
              className="p-4 underline"
              onClick={() => failed.forEach((q) => void q.refetch())}
            >
              Some updates failed. Retry
            </button>
          )}
          {loading && !items.length && <FeedPlaceholder />}
          {!loading && !items.length && (
            <div className="club-box text-sm text-muted-foreground">
              {term || days ? <button className="underline" onClick={() => { setSearch(''); setDays(0); }}>No matching discussions. Clear filters</button> : filter === 'Following'
                ? 'Join a community or follow a news source to fill this feed.'
                : 'No updates yet. Explore communities or check back later.'}
            </div>
          )}
          {items.slice(0, limit).map((i) => (
            <article className="club-story" key={i.url}>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {i.post ? (
                    <span aria-hidden="true" className="club-emblem">{i.label?.slice(0, 1)}</span>
                  ) : (
                    <Newspaper size={15} />
                  )}
                   {i.post ? <Link className="truncate font-semibold text-foreground hover:underline" to={'/community?group=' + i.post.group_id}>{i.label}</Link> : <strong className="truncate">{i.label}</strong>} ·{' '}
                  {formatDistanceToNow(new Date(i.date), { addSuffix: true })}
                </div>
                <Link to={i.url} className="block hover:underline decoration-muted-foreground/50"><h3 className="mt-2 font-semibold text-lg tracking-tight">
                  {i.title}
                </h3>
                {!prefs.compact && (
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                    {i.text}
                  </p>
                )}
              </Link>
              <div className="club-actions">
                {i.post && (
                  <div className="inline-flex items-center gap-1 bg-muted rounded-full text-foreground font-semibold">
                    {([1, 0, -1] as const).map(value => value === 0 ? (
                      <span key={0} className={id ? '' : 'px-3 py-2'}>
                        {i.post!.upvotes - i.post!.downvotes}<span className="sr-only"> points</span>
                      </span>
                    ) : id ? (
                    <button
                      key={value}
                      disabled={vote.isPending}
                      aria-label={value === 1 ? 'Upvote' : 'Downvote'}
                      aria-pressed={i.post?.vote === value}
                      onClick={() =>
                        vote.mutate(
                          { post_id: i.post?.id, vote_type: value },
                          {
                            onError: () =>
                              toast({
                                title: 'Vote failed',
                                variant: 'destructive',
                              }),
                          },
                        )
                      }
                    >
                      {value === 1 ? (
                        <ArrowUp size={16} />
                      ) : (
                        <ArrowDown size={16} />
                      )}
                    </button>
                    ) : null)}
                  </div>
                )}
                {i.post && <Link to={i.url}><MessageCircle size={15} />{i.post.comment_count} replies</Link>}
                {id && <ReadingActions id={id} url={i.url} />}
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        location.origin + i.url,
                      );
                      toast({ title: 'Link copied' });
                    } catch {
                      toast({ title: 'Copy unavailable' });
                    }
                  }}
                >
                  <Share2 size={15} />
                  Share
                </button>
              </div>
            </article>
          ))}
          {items.length > limit && (
            <button
              className="club-box w-full"
              onClick={() => setLimit(limit + 8)}
            >
              Show more
            </button>
          )}
        </>
      )}
    </section>
  );
}
