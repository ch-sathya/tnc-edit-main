import { readSearches, saveSearches } from '@/lib/searchHistory';
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  User,
  FolderOpen,
  Users,
  GitBranch,
  Loader2,
  MessageSquare,
  Newspaper,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

interface SearchResult {
  type: 'user' | 'project' | 'room' | 'repository' | 'community' | 'news';
  id: string;
  title: string;
  subtitle?: string;
  image?: string | null;
  url: string;
}

export const GlobalSearch: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <SearchDialog key={user?.id ?? 'guest'} userId={user?.id} />;
};

function SearchDialog({ userId }: { userId?: string }) {
  const generation = useRef(0);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [partial, setPartial] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    setRecentSearches(readSearches(userId));
  }, [userId]);

  // Keyboard shortcut (Cmd/Ctrl + K)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  // Search function
  const performSearch = useCallback(async (input: string, request: number) => {
    const searchQuery = input
      .trim()
      .slice(0, 100)
      .replace(/[^\p{L}\p{N} .@+#-]/gu, ' ')
      .trim();
    if (!searchQuery.trim() || searchQuery.length < 2) {
      setLoading(false);
      setResults([]);
      return;
    }

    setLoading(true);
    const searchResults: SearchResult[] = [];

    try {
      const pattern = '%' + searchQuery + '%';
      const responses = await Promise.all([
        supabase
          .from('profiles')
          .select('user_id,username,display_name,avatar_url')
          .eq('is_public', true)
          .or(`username.ilike.${pattern},display_name.ilike.${pattern}`)
          .limit(5),
        supabase
          .from('projects')
          .select('id,title,description')
          .eq('status', 'published')
          .ilike('title', pattern)
          .limit(5),
        supabase
          .from('collaboration_rooms')
          .select('id,name,description')
          .eq('is_private', false)
          .ilike('name', pattern)
          .limit(5),
        supabase
          .from('repositories')
          .select('id,name,description,user_id')
          .eq('visibility', 'public')
          .ilike('name', pattern)
          .limit(5),
        supabase
          .from('community_groups')
          .select('id,name,description')
          .eq('is_private', false)
          .ilike('name', pattern)
          .limit(5),
        supabase
          .from('news')
          .select('id,title,source')
          .eq('published', true)
          .ilike('title', pattern)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);
      if (generation.current !== request) return;
      setPartial(responses.some((r) => !!r.error));
      const [
        { data: users },
        { data: projects },
        { data: rooms },
        { data: repos },
        { data: groups },
        { data: stories },
      ] = responses;
      for (const g of groups ?? [])
        searchResults.push({
          type: 'community',
          id: g.id,
          title: g.name,
          subtitle: g.description?.slice(0, 50) || 'Public group',
          url: '/community?group=' + g.id,
        });
      for (const story of stories ?? [])
        searchResults.push({
          type: 'news',
          id: story.id,
          title: story.title,
          subtitle: story.source || 'News',
          url: '/news/' + story.id,
        });
      if (users) {
        users.forEach((user) => {
          searchResults.push({
            type: 'user',
            id: user.user_id,
            title: user.display_name || user.username || 'User',
            subtitle: user.username ? `@${user.username}` : undefined,
            image: user.avatar_url,
            url: `/user/${user.user_id}`,
          });
        });
      }

      if (projects) {
        projects.forEach((project) => {
          searchResults.push({
            type: 'project',
            id: project.id,
            title: project.title,
            subtitle: project.description?.slice(0, 50) || 'No description',
            url: `/projects/${project.id}`,
          });
        });
      }

      if (rooms) {
        rooms.forEach((room) => {
          searchResults.push({
            type: 'room',
            id: room.id,
            title: room.name,
            subtitle: room.description?.slice(0, 50) || 'Collaboration room',
            url: `/collaborate/${room.id}`,
          });
        });
      }

      if (repos) {
        repos.forEach((repo) => {
          searchResults.push({
            type: 'repository',
            id: repo.id,
            title: repo.name,
            subtitle: repo.description?.slice(0, 50) || 'Repository',
            url: `/user/${repo.user_id}#repositories`,
          });
        });
      }

      if (generation.current === request) setResults(searchResults);
    } catch {
      if (generation.current === request) {
        setPartial(true);
        setResults([]);
      }
    } finally {
      if (generation.current === request) setLoading(false);
    }
  }, []);

  // Debounced search
  useEffect(() => {
    const request = ++generation.current;
    setResults([]);
    setPartial(false);
    setLoading(query.trim().length >= 2);
    if (!open) return;
    const timer = setTimeout(() => {
      performSearch(query, request);
    }, 300);
    return () => clearTimeout(timer);
  }, [open, query, performSearch]);

  const handleSelect = (result: SearchResult) => {
    // Save to recent searches
    const newRecent = [
      result.title,
      ...recentSearches.filter((r) => r !== result.title),
    ].slice(0, 5);
    setRecentSearches(newRecent);
    saveSearches(newRecent, userId);

    setOpen(false);
    setQuery('');
    navigate(result.url);
  };

  const getIcon = (type: SearchResult['type']) => {
    switch (type) {
      case 'community':
        return <MessageSquare className="h-4 w-4" />;
      case 'news':
        return <Newspaper className="h-4 w-4" />;
      case 'user':
        return <User className="h-4 w-4" />;
      case 'project':
        return <FolderOpen className="h-4 w-4" />;
      case 'room':
        return <Users className="h-4 w-4" />;
      case 'repository':
        return <GitBranch className="h-4 w-4" />;
    }
  };

  const getTypeLabel = (type: SearchResult['type']) => {
    switch (type) {
      case 'news':
        return 'News';
      case 'community':
        return 'Group';
      case 'user':
        return 'User';
      case 'project':
        return 'Project';
      case 'room':
        return 'Room';
      case 'repository':
        return 'Repo';
    }
  };

  // Group results by type
  const groupedResults = results.reduce(
    (acc, result) => {
      if (!acc[result.type]) acc[result.type] = [];
      acc[result.type].push(result);
      return acc;
    },
    {} as Record<string, SearchResult[]>,
  );

  return (
    <>
      {/* Search trigger button */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Search The Night Club"
        className="flex items-center justify-center gap-2 h-10 w-10 md:h-auto md:w-auto md:px-3 md:py-1.5 text-sm md:text-muted-foreground md:bg-secondary/50 md:border border-border rounded-lg hover:bg-secondary transition-colors"
      >
        <Search className="h-4 w-4" />
        <span className="hidden md:inline">Search</span>
      </button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          aria-label="Search the site"
          placeholder="Search people, groups, news…"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          {partial && !loading && (
            <p role="status" className="p-3 text-sm text-muted-foreground">
              Some results could not load.{' '}
              <button
                className="underline"
                onClick={() => void performSearch(query, ++generation.current)}
              >
                Retry
              </button>
            </p>
          )}
          {loading && (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {!loading && query.length < 2 && recentSearches.length > 0 && (
            <CommandGroup heading="Recent Searches">
              {recentSearches.map((search, i) => (
                <CommandItem key={i} onSelect={() => setQuery(search)}>
                  <Search className="mr-2 h-4 w-4 text-muted-foreground" />
                  {search}
                </CommandItem>
              ))}
              <CommandItem
                onSelect={() => {
                  saveSearches([], userId);
                  setRecentSearches([]);
                }}
              >
                Clear recent searches
              </CommandItem>
            </CommandGroup>
          )}

          {!loading &&
            !partial &&
            query.length >= 2 &&
            results.length === 0 && (
              <CommandEmpty>No results found.</CommandEmpty>
            )}

          {!loading &&
            Object.entries(groupedResults).map(([type, items], groupIndex) => (
              <React.Fragment key={type}>
                {groupIndex > 0 && <CommandSeparator />}
                <CommandGroup
                  heading={
                    type === 'community'
                      ? 'Communities'
                      : type === 'news'
                        ? 'News'
                        : type === 'repository'
                          ? 'Repositories'
                          : type.charAt(0).toUpperCase() + type.slice(1) + 's'
                  }
                >
                  {items.map((result) => (
                    <CommandItem
                      key={`${result.type}-${result.id}`}
                      onSelect={() => handleSelect(result)}
                      className="flex items-center gap-3 cursor-pointer"
                    >
                      {result.type === 'user' && result.image ? (
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={result.image} />
                          <AvatarFallback>{result.title[0]}</AvatarFallback>
                        </Avatar>
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center">
                          {getIcon(result.type)}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground truncate">
                          {result.title}
                        </p>
                        {result.subtitle && (
                          <p className="text-sm text-muted-foreground truncate">
                            {result.subtitle}
                          </p>
                        )}
                      </div>
                      <Badge variant="outline" className="text-xs">
                        {getTypeLabel(result.type)}
                      </Badge>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </React.Fragment>
            ))}

          {!loading && !query && (
            <CommandGroup heading="Quick Actions">
              <CommandItem
                onSelect={() => {
                  setOpen(false);
                  navigate('/projects');
                }}
              >
                <FolderOpen className="mr-2 h-4 w-4" />
                Browse Projects
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  setOpen(false);
                  navigate('/collaborate');
                }}
              >
                <Users className="mr-2 h-4 w-4" />
                Join Collaboration Room
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  setOpen(false);
                  navigate('/community');
                }}
              >
                <User className="mr-2 h-4 w-4" />
                Explore Community
              </CommandItem>
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
