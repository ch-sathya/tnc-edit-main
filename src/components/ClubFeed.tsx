import { allowedStory, follows } from '@/lib/newsDiscovery';
import ReadingActions from '@/components/ReadingActions';
import ReadingList from '@/components/ReadingList';
import { isLibrary, libraryModes } from '@/lib/reading';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MessagesSquare, Newspaper, Share2 } from 'lucide-react';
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
      <div className="club-tabs flex-wrap">
        {[
          ...(community
            ? ['Hot', 'New', 'Top', 'Rising']
            : ['For you', 'Latest']),
          ...(id ? ['Following', ...libraryModes] : []),
        ].map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              setLimit(8);
            }}
          >
            {f}
          </button>
        ))}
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
          {loading && (
            <div
              role="status"
              aria-label="Loading feed"
              className="club-skeleton"
            />
          )}
          {!loading && !items.length && (
            <div className="club-box text-sm text-muted-foreground">
              {filter === 'Following'
                ? 'Join a community or follow a news source to fill this feed.'
                : 'No updates yet. Explore communities or check back later.'}
            </div>
          )}
          {items.slice(0, limit).map((i) => (
            <article className="club-story" key={i.url}>
              <Link to={i.url} className="block">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {i.post ? (
                    <MessagesSquare size={15} />
                  ) : (
                    <Newspaper size={15} />
                  )}
                  <strong className="truncate">{i.label}</strong> ·{' '}
                  {formatDistanceToNow(new Date(i.date), { addSuffix: true })}
                </div>
                <h3 className="mt-2 font-semibold text-lg tracking-tight">
                  {i.title}
                </h3>
                {!prefs.compact && (
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                    {i.text}
                  </p>
                )}
              </Link>
              <div className="club-actions">
                {id &&
                  i.post &&
                  ([1, -1] as const).map((value) => (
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
                  ))}
                {i.post && (
                  <>
                    <span>{i.post.upvotes - i.post.downvotes} points</span>
                    <Link to={i.url}>{i.post.comment_count} replies</Link>
                  </>
                )}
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
