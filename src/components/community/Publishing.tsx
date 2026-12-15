import { useSchedule } from '@/hooks/useSchedule';
import { useMutation, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export function Poll({
  post,
  choices,
  ends,
  member,
}: {
  post: string;
  choices: string[];
  ends?: string | null;
  member?: boolean;
}) {
  const { user } = useAuth();
  const results = useQuery({
    queryKey: ['poll', post, user?.id, member],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('poll_results', {
        p_post: post,
      });
      if (error || !data?.length) throw new Error('Results unavailable');
      return data;
    },
    refetchInterval: 30000,
    retry: 1,
  });
  const vote = useMutation({
    mutationFn: async (choice: number) => {
      const { error } = await supabase.rpc('vote_poll', {
        p_post: post,
        p_choice: choice,
      });
      if (error) throw error;
    },
    onError: () =>
      toast.error('Vote unavailable. Check membership and poll status.'),
    onSettled: async () => {
      await results.refetch();
    },
  });
  if (results.isError)
    return (
      <Button variant="outline" onClick={() => results.refetch()}>
        Retry poll results
      </Button>
    );
  if (!results.data) return <p role="status">Loading poll…</p>;
  const total = results.data.reduce((sum, row) => sum + row.votes, 0);
  const closed = results.data[0].closed;
  const canVote = !closed && user && member;
  return (
    <section className="space-y-2 my-4" aria-label="Poll">
      {results.data.map((row) => {
        const percent = total ? Math.round((100 * row.votes) / total) : 0;
        return (
          <button
            key={row.option_number}
            disabled={!canVote || vote.isPending}
            aria-pressed={row.mine}
            onClick={() => vote.mutate(row.option_number)}
            className="relative overflow-hidden rounded-lg border p-3 flex justify-between gap-3 items-center w-full text-sm text-left enabled:hover:border-foreground aria-pressed:border-foreground"
          >
            <span
              className="absolute inset-y-0 left-0 bg-muted transition-all motion-reduce:transition-none"
              style={{ width: percent + '%' }}
            />
            <span className="relative break-all">
              {choices[row.option_number - 1]}
              {row.mine ? ' ✓' : ''}
            </span>
            <span className="relative tabular-nums whitespace-nowrap">
              {row.votes} · {percent}%
            </span>
          </button>
        );
      })}
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {total} {total === 1 ? 'vote' : 'votes'} ·{' '}
        {closed ? 'Closed' : 'Closes ' + new Date(ends!).toLocaleString()}
      </p>
      {!closed && (
        <p className="text-xs">
          {canVote
            ? 'Select an option to vote. You can change your vote until the poll closes.'
            : user
              ? 'Join this group to vote.'
              : 'Sign in and join this group to vote.'}
        </p>
      )}
    </section>
  );
}

export function ScheduledList({ group }: { group: string }) {
  const { key, refresh } = useSchedule(group);
  const list = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('scheduled_posts')
        .select('id,title,publish_at')
        .eq('group_id', group)
        .order('publish_at');
      if (error) throw error;
      return data;
    },
    refetchInterval: 60000,
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('scheduled_posts')
        .delete()
        .eq('id', id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onSuccess: () => toast.success('Scheduled post cancelled'),
    onError: () =>
      toast.error('Unable to cancel. This post may already be published.'),
    onSettled: refresh,
  });
  if (list.isError)
    return (
      <Button onClick={() => list.refetch()}>Retry scheduled posts</Button>
    );
  if (!list.data?.length) return null;
  return (
    <section className="club-box text-sm">
      <h3 className="font-medium">Your scheduled posts</h3>
      {list.data.map((item) => (
        <div
          key={item.id}
          className="flex items-center gap-2 border-t pt-2 mt-2"
        >
          <div className="flex-1 min-w-0 break-words">
            {item.title}
            <p className="text-xs text-muted-foreground">
              {new Date(item.publish_at).toLocaleString()}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={cancel.isPending}
            onClick={() => {
              if (window.confirm('Cancel this scheduled post?'))
                cancel.mutate(item.id);
            }}
          >
            Cancel post
          </Button>
        </div>
      ))}
    </section>
  );
}
