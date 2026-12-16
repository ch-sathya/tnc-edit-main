import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Clock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Radio,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { useAuth } from '@/hooks/useAuth';
import { useReading } from '@/hooks/useReading';
import { useNewsStatus, useRefreshNews } from '@/hooks/useNews';
import { supabase } from '@/integrations/supabase/client';
import { clearNewsCache } from '@/lib/news';
import {
  allowedStory,
  follows,
  newsTopics,
  normalize,
  publisher,
  storyText,
  topics,
} from '@/lib/newsDiscovery';
import { isLibrary, libraryModes } from '@/lib/reading';
import type { NewsArticle } from '@/types/community';
import { Button } from '@/components/ui/button';
import { FeedPlaceholder } from './PageLoader';
import ReadingActions from './ReadingActions';
import ReadingList from './ReadingList';
import RetryHandler from './RetryHandler';

interface NewsFeedProps {
  limit?: number;
  category?: string;
  showRefreshButton?: boolean;
  onArticleClick?: (article: NewsArticle) => void;
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date unavailable';
  return Math.abs(Date.now() - date.getTime()) < 86400000
    ? formatDistanceToNow(date, { addSuffix: true })
    : format(date, 'MMM d, yyyy');
}

export function NewsFeed({
  limit = 12,
  category,
  showRefreshButton = true,
  onArticleClick,
}: NewsFeedProps) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { prefs, toggle, update } = useReading(user?.id);
  const modes = user
    ? [
        'Latest',
        ...(prefs.personalized ? ['For you'] : []),
        'Following',
        ...libraryModes,
      ]
    : ['Latest'];
  const mode = modes.find((m) => m === params.get('view')) || 'Latest';
  const topic = topics.find((t) => t.key === params.get('topic'));
  const [search, setSearch] = useState('');
  const [extra, setExtra] = useState(0);
  const { hasMore, articles, isLoading, error, isEmpty, refetch } =
    useNewsStatus({ limit: limit + extra, category });
  const refresh = useRefreshNews();
  useEffect(() => {
    const channel = supabase
      .channel('news-live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'news' },
        () => {
          clearNewsCache();
          void refetch();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refetch]);
  function change(key: string, value?: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }
  const eligible = articles.filter((a) => allowedStory(a, prefs));
  const publishers = [...new Set(eligible.map(a => a.author))].sort();
  const selectedPublisher = params.get('publisher') || '';
  const visible = eligible.filter(
    (a) =>
      (!selectedPublisher || a.author === selectedPublisher) &&
      (mode !== 'Following' || follows(a, prefs)) &&
      (!topic || newsTopics(a).includes(topic.key)) &&
      normalize(a.author + ' ' + storyText(a)).includes(normalize(search)),
  );
  if (mode === 'For you')
    visible.sort(
      (a, b) => Number(follows(b, prefs)) - Number(follows(a, prefs)),
    );
  const newest = articles[0]?.published_at;
  const stale = newest && Date.now() - Date.parse(newest) > 86400000;
  const open = (a: NewsArticle) => {
    if (onArticleClick) onArticleClick(a);
    else navigate('/news/' + a.id, { state: { fromNews: true } });
  };
  const library = user && isLibrary(mode);
  const heading =
    category && category !== 'all'
      ? category.charAt(0).toUpperCase() + category.slice(1) + ' News'
      : 'Latest News';
  return (
    <section aria-label="News feed" className="club-grid">
      <div className="min-w-0 space-y-3 sm:space-y-4">
        {showRefreshButton && (
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div>
              <h2 className="font-semibold text-xl">
                {library ? 'Reading list' : heading}
              </h2>
              {!library && newest && (
                <p className="text-xs text-muted-foreground mt-1">
                  Newest · {dateLabel(newest)}
                </p>
              )}
            </div>
            {!library && (
              <Button
                variant="outline"
                disabled={refresh.isPending}
                onClick={() => refresh.mutate()}
                aria-label="Refresh news articles"
              >
                <RefreshCw
                  size={15}
                  className={refresh.isPending ? 'animate-spin' : ''}
                />{' '}
                Refresh
              </Button>
            )}
          </div>
        )}
        {user && (
          <div className="club-tabs flex-wrap pb-0">
            {modes.map((m) => (
              <button
                key={m}
                aria-pressed={m === mode}
                onClick={() => change('view', m === 'Latest' ? undefined : m)}
              >
                {m}
              </button>
            ))}
          </div>
        )}
        {user && isLibrary(mode) ? (
          <ReadingList
            key={user.id + mode}
            id={user.id}
            mode={mode}
            scope="news"
          />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
            <label className="flex flex-1 min-w-40 gap-2 border rounded-full px-3 py-2 text-sm items-center focus-within:ring-2 ring-ring">
              <Search size={16} className="text-muted-foreground" />
              <input
                className="w-full min-w-0 bg-transparent outline-none"
                aria-label="Filter loaded stories"
                placeholder="Filter by headline, publisher or tag"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button type="button" onClick={() => setSearch('')}>
                  Clear
                </button>
              )}
            </label>
            <select className="bg-card rounded-full border text-sm h-10 px-3 max-w-full"
              aria-label="Filter by publisher" value={selectedPublisher}
              onChange={event => change('publisher', event.target.value)}>
              <option value="">All publishers</option>
              {selectedPublisher && !publishers.includes(selectedPublisher) && <option>{selectedPublisher}</option>}
              {publishers.map(name => <option key={name}>{name}</option>)}
            </select>
            </div>
            <div className="hidden sm:flex flex-wrap gap-2">
              {topics.map((t) => (
                <button
                  key={t.key}
                  onClick={() =>
                    change('topic', topic === t ? undefined : t.key)
                  }
                  aria-pressed={topic === t}
                  className="rounded-full border text-xs px-3 py-2 hover:bg-muted aria-pressed:bg-foreground aria-pressed:text-background"
                >
                  {t.label} ·{' '}
                  {eligible.filter((a) => newsTopics(a).includes(t.key)).length}
                </button>
              ))}
            </div>
            {topic && !library && user && (
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold mb-2">{topic.label}</h3>
                <Button
                  aria-pressed={prefs.interests.includes(topic.key)}
                  onClick={() => toggle('interests', topic.key)}
                >
                  {prefs.interests.includes(topic.key)
                    ? 'Unfollow topic'
                    : 'Follow topic'}
                </Button>
              </div>
            )}
            {error ? (
              <RetryHandler
                error={error}
                onRetry={async () => {
                  await refetch();
                }}
                title="Failed to load news articles"
                description="There was an error fetching the latest news. This might be due to a network problem or the news service being temporarily unavailable."
                maxRetries={3}
                showNetworkStatus
              />
            ) : isLoading ? (
              <FeedPlaceholder label="Loading news" count={Math.min(limit, 4)} />
            ) : isEmpty ? (
              <div role="status" className="club-box">
                <h3>No news articles available</h3>
                <p className="text-muted-foreground">
                  {category && category !== 'all'
                    ? 'No articles found in the ' + category + ' category.'
                    : 'Check back later for the latest updates.'}
                </p>
              </div>
            ) : (
              <>
                {stale && (
                  <div
                    className="rounded-lg border px-3 py-2 text-xs text-muted-foreground"
                    role="status"
                  >
                    No new stories in this category in the last 24 hours.
                  </div>
                )}
                {!visible.length && (
                  <div className="club-box text-sm">
                    No matching stories in the loaded selection.{' '}
                    {mode === 'Following'
                      ? 'Follow a publisher or topic to fill this view.'
                      : 'Try another topic or clear your filter.'}
                  </div>
                )}
                <div role="feed" aria-label="News articles">
                  {visible.map((article) => {
                    const source = publisher(article.source_url);
                    const followed = prefs.sources.includes(article.author);
                    return (
                      <article
                        key={article.id}
                        className="club-story cursor-pointer focus-visible:ring-2 rounded-lg"
                        aria-labelledby={'headline-' + article.id}
                        tabIndex={0}
                        onClick={() => open(article)}
                        onKeyDown={(e) => {
                          if (
                            e.target === e.currentTarget &&
                            ['Enter', ' '].includes(e.key)
                          ) {
                            e.preventDefault();
                            open(article);
                          }
                        }}
                      >
                        <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                          <span aria-hidden="true" className="club-emblem">{article.author.slice(0, 1)}</span>
                          <strong className="text-foreground">
                            {article.author}
                          </strong>{' '}
                          · <time>{dateLabel(article.published_at)}</time>
                          {article.read_time && (
                            <span className="inline-flex gap-1 items-center">
                              <Clock size={12} />
                              {article.read_time} min
                            </span>
                          )}
                          <span className="ml-auto uppercase font-mono">
                            {article.category}
                          </span>
                        </div>
                        <h3
                          id={'headline-' + article.id}
                          className="font-semibold mt-2 text-lg sm:text-xl tracking-tight leading-snug"
                        >
                          {article.title}
                        </h3>
                        {!prefs.compact && (
                          <p className="text-sm mt-2 text-muted-foreground line-clamp-2">
                            {article.summary}
                          </p>
                        )}
                        {!prefs.compact && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {article.tags?.slice(0, 3).map((tag) => (
                              <button
                                key={tag}
                                className="text-xs text-muted-foreground underline underline-offset-4"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSearch(tag);
                                }}
                              >
                                {tag}
                              </button>
                            ))}
                          </div>
                        )}
                        <div
                          className="club-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {user && (
                            <>
                              <ReadingActions
                                id={user.id}
                                url={'/news/' + article.id}
                              />
                              <button
                                aria-pressed={followed}
                                onClick={() =>
                                  toggle('sources', article.author)
                                }
                              >
                                {followed ? 'Following' : 'Follow'}{' '}
                                {article.author}
                              </button>
                              <button
                                onClick={() =>
                                  update({
                                    muted: [...prefs.muted, article.author],
                                    sources: prefs.sources.filter(
                                      (s) => s !== article.author,
                                    ),
                                  })
                                }
                              >
                                Mute source
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => open(article)}
                            aria-label={'Read full article: ' + article.title}
                          >
                            Read article
                          </button>
                          {source && (
                            <a
                              href={source.href}
                              rel="noopener noreferrer"
                              target="_blank"
                              className="max-w-full"
                            >
                              <span className="truncate">
                                {source.hostname}
                              </span>
                              <ArrowUpRight size={14} />
                            </a>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
                {hasMore && (
                  <Button
                    variant="outline"
                    onClick={() => setExtra((n) => n + limit)}
                  >
                    Load more stories
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </div>
      <aside className="min-w-0 space-y-3 sm:space-y-4">
        <div className="club-box">
          <h3 className="font-semibold flex gap-2 items-center">
            <Radio size={16} />
            Publishers
          </h3>
          <p className="text-xs text-muted-foreground my-3">
            Filter this selection by publisher.
          </p>
          {[...new Set(eligible.map((a) => a.author))]
            .slice(0, 8)
            .map((source) => (
              <button
                className="club-row w-full text-left"
                key={source}
                onClick={() => {
                  setSearch('');
                  const next = new URLSearchParams(params);
                  next.set('publisher', source);
                  next.delete('view');
                  setParams(next);
                  window.scrollTo(0, 0);
                }}
              >
                Browse {source}
                <span className="text-muted-foreground">
                  {eligible.filter((a) => a.author === source).length}
                </span>
              </button>
            ))}
          {user && (
            <Link className="club-row" to="/settings?tab=appearance">
              Topics and muted keywords <SlidersHorizontal size={15} />
            </Link>
          )}
        </div>
      </aside>
    </section>
  );
}
export default NewsFeed;
