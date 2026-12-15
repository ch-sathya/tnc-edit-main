import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { Link } from 'react-router-dom';
import { signInPath } from '@/lib/safeRedirect';

export function RequestMembership({ group }: { group: string }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const requests = useQuery({
    queryKey: ['my-requests', user?.id],
    enabled: !!user,
    queryFn: async () =>
      (
        await supabase
          .from('community_join_requests')
          .select('id,group_id')
          .eq('applicant', user!.id)
          .throwOnError()
      ).data,
  });
  const pending = requests.data?.find((row) => row.group_id === group);
  const change = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in');
      if (pending)
        await supabase
          .from('community_join_requests')
          .delete()
          .eq('id', pending.id)
          .throwOnError();
      else
        await supabase
          .from('community_join_requests')
          .insert({ group_id: group, applicant: user.id })
          .throwOnError();
    },
    onSuccess: () =>
      toast.success(pending ? 'Request withdrawn' : 'Membership requested'),
    onError: () =>
      toast.error('Request unavailable. Check membership and retry.'),
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: ['my-requests'] });
      await client.invalidateQueries({ queryKey: ['communityGroups'] });
    },
  });
  if (!user)
    return (
      <Link to={signInPath('/community?group=' + group)}>
        Sign in to request access
      </Link>
    );
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={change.isPending || requests.isLoading}
      onClick={(e) => {
        e.stopPropagation();
        if (requests.isError) void requests.refetch();
        else change.mutate();
      }}
    >
      {requests.isError
        ? 'Retry access check'
        : pending
          ? 'Withdraw request'
          : 'Request access'}
    </Button>
  );
}

export function JoinRequests({ group, id }: { group: string; id: string }) {
  const client = useQueryClient();
  const queue = useQuery({
    queryKey: ['join-queue', group, id],
    gcTime: 0,
    queryFn: async () => {
      const { data } = await supabase
        .from('community_join_requests')
        .select('id,applicant,requested_at')
        .eq('group_id', group)
        .order('requested_at')
        .limit(100)
        .throwOnError();
      if (!data.length) return [];
      const users = await supabase
        .from('profiles')
        .select('user_id,username')
        .in(
          'user_id',
          data.map((r) => r.applicant),
        )
        .throwOnError();
      return data.map((r) => ({
        ...r,
        username: users.data.find((u) => u.user_id === r.applicant)?.username,
      }));
    },
  });
  const review = useMutation({
    mutationFn: async ({
      request,
      approve,
    }: {
      request: string;
      approve: boolean;
    }) => {
      await supabase
        .rpc('review_join_request', { p_request: request, p_approve: approve })
        .throwOnError();
    },
    onError: () =>
      toast.error('Unable to review. Check your role and try again.'),
    onSettled: async () => {
      await Promise.all([
        queue.refetch(),
        client.invalidateQueries({ queryKey: ['communityGroups'] }),
      ]);
    },
  });
  return (
    <section>
      <h3 className="font-semibold">Membership requests</h3>
      {queue.isError ? (
        <Button onClick={() => void queue.refetch()}>Retry requests</Button>
      ) : queue.isFetching ? (
        <p role="status">Loading requests…</p>
      ) : queue.data?.length ? (
        queue.data.map((row) => (
          <div className="club-row flex-wrap" key={row.id}>
            <span>
              {row.username
                ? '@' + row.username
                : 'Member ' + row.applicant.slice(0, 8)}
            </span>
            <div className="flex gap-1">
              {['Approve', 'Decline'].map((label, n) => (
                <Button
                  key={label}
                  disabled={review.isPending}
                  variant={n ? 'outline' : 'default'}
                  size="sm"
                  onClick={() =>
                    review.mutate({ request: row.id, approve: n === 0 })
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">No pending requests</p>
      )}
    </section>
  );
}
