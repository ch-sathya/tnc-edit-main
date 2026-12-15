import {useRecordView} from '@/hooks/useReading';
import ReadingActions from '@/components/ReadingActions';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useGroupsForFeed } from '@/hooks/useGroupsForFeed';
import { useCreatePost } from '@/hooks/useCommunityPosts';
import { supabase } from '@/integrations/supabase/client';
import { signInPath } from '@/lib/safeRedirect';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function StoryDiscussion({
  story,
  title,
  author,
}: {
  story: string;
  title: string;
  author: string;
}) {
  const { user } = useAuth();
  const groups = useGroupsForFeed(user?.id ?? '');
  const publicGroups = groups.data?.filter((g) => g.is_private === false) ?? [];
  const ids = publicGroups.map((g) => g.id);
  const joined = groups.data?.filter((g) => g.joined) ?? [];
  const [group, setGroup] = useState('');
  const [draft, setDraft] = useState('');
  const create = useCreatePost();
  const navigate = useNavigate();
  const article = '/news/' + encodeURIComponent(story);
  useRecordView(user?.id,article);
  const prefix = '[Story ' + article + ']';
  const discussions = useQuery({
    queryKey: ['community-posts', 'news', story, user?.id, ids],
    enabled: !!ids.length && /^[\w-]+$/.test(story),
    queryFn: async () =>
      (
        await supabase
          .from('community_posts')
          .select('id,title,group_id,comment_count')
          .in('group_id', ids)
          .like('content', prefix + '%')
          .order('created_at', { ascending: false })
          .limit(20)
          .throwOnError()
      ).data.filter((p) => ids.includes(p.group_id)),
  });
  return (
    <section className="club-box mt-6 space-y-4">
      {user&&<div className="club-actions"><ReadingActions id={user.id} url={article}/></div>}
      <h2 className="text-xl font-semibold">Community discussions</h2>
      {groups.isLoading || discussions.isLoading ? (
        <div
          className="club-skeleton"
          role="status"
          aria-label="Loading discussions"
        />
      ) : groups.isError || discussions.isError ? (
        <Button
          onClick={() =>
            groups.isError ? void groups.refetch() : void discussions.refetch()
          }
        >
          Retry discussions
        </Button>
      ) : discussions.data?.length ? (
        discussions.data.map((p) => (
          <Link
            className="club-row"
            key={p.id}
            to={'/community?group=' + p.group_id + '&post=' + p.id}
          >
            {publicGroups.find((g) => g.id === p.group_id)?.name} · {p.title} (
            {p.comment_count})
          </Link>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">
          No public discussions yet.
        </p>
      )}
      {!user ? (
        <Link className="underline" to={signInPath(article)}>
          Sign in to discuss
        </Link>
      ) : joined.length ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              create.isPending ||
              !draft.trim() ||
              !joined.some((g) => g.id === group)
            )
              return;
            create.mutate(
              {
                group_id: group,
                title: title.slice(0, 300),
                content: prefix + ' · ' + author + '\n\n' + draft.trim(),
              },
              {
                onSuccess: (p) =>
                  navigate('/community?group=' + group + '&post=' + p.id),
              },
            );
          }}
        >
          <select
            aria-label="Post to community"
            required
            className="rounded-lg border bg-background px-3 py-2 max-w-full"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="">Choose a community</option>
            {joined.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {g.is_private === false ? 'public' : 'private'}
              </option>
            ))}
          </select>
          <Textarea
            aria-label="Discussion text"
            maxLength={4000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="What stood out to you?"
          />
          <p className="text-sm text-muted-foreground">
            The post includes this headline and a link to the story. Only public
            discussions appear here.
          </p>
          {create.isError && (
            <p role="alert">Could not publish. Your draft is still here.</p>
          )}
          <Button
            type="submit"
            disabled={!group || !draft.trim() || create.isPending}
          >
            {create.isPending ? 'Publishing…' : 'Post to community'}
          </Button>
        </form>
      ) : (
        <Link className="underline" to="/community">
          Join a community to start a discussion
        </Link>
      )}
    </section>
  );
}
