import { topics } from '@/lib/newsDiscovery';
import { useSearchParams } from 'react-router-dom';
import Navigation from '@/components/Navigation';

import { NewsFeed } from '@/components/NewsFeed';
import NewsErrorBoundary from '@/components/NewsErrorBoundary';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
const News = () => {
  const [params, setParams] = useSearchParams();

  const categories = [
    { value: 'all', label: 'All news' },
    { value: 'ai', label: 'AI industry' },
    { value: 'tech', label: 'Technology' },
    { value: 'software', label: 'Software' },
    { value: 'development', label: 'Development' },
  ];
  const category =
    categories.find((c) => c.value === params.get('category'))?.value ?? 'all';
  const setCategory = (value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === 'all') next.delete('category');
      else next.set('category', value);
      next.delete('topic');
      return next;
    });
  return (
    <>
      <Navigation />
      <NewsErrorBoundary feature="feed">
        <main
          className="min-h-screen mb-24 bg-transparent p-3 sm:p-6"
          role="main"
        >
          <div className="max-w-6xl mx-auto">
            <header className="mb-3 sm:mb-8">
              <span className="club-label hidden sm:inline">
                The Night Club / Briefing
              </span>
              <h1 className="text-2xl sm:text-4xl font-semibold mt-2 tracking-tight">
                Technology & AI News
              </h1>
              <p className="mt-2 text-muted-foreground hidden sm:block">
                Latest stories from technology, software, and AI sources.
              </p>
            </header>

            <div className="grid grid-cols-2 gap-2 sm:hidden mb-4 text-sm">
              <select
                className="bg-card rounded-lg border px-2 h-10"
                aria-label="News category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                className="bg-card rounded-lg border px-2 h-10"
                aria-label="News topic"
                value={params.get('topic') || ''}
                onChange={(e) => {
                  const next = new URLSearchParams(params);
                  if (e.target.value) next.set('topic', e.target.value);
                  else next.delete('topic');
                  setParams(next);
                }}
              >
                <option value="">All topics</option>
                {topics.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <Tabs
              value={category}
              onValueChange={setCategory}
              className="mb-6 hidden sm:block"
            >
              <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
                {categories.map((item) => (
                  <TabsTrigger
                    key={item.value}
                    value={item.value}
                    className="min-h-10"
                  >
                    {item.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {/* News feed component */}
            <NewsFeed
              key={category}
              limit={12}
              category={category}
              showRefreshButton={true}
            />
          </div>
        </main>
      </NewsErrorBoundary>
    </>
  );
};
export default News;
