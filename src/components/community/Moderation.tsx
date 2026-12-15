import { JoinRequests } from './JoinRequests';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { postLink } from '@/lib/reading';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

export function ReportButton({
  post,
  comment,
}: {
  post: string;
  comment?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('Spam');
  const [detail, setDetail] = useState('');
  const submit = useMutation({
    mutationFn: async () => {
      await supabase
        .rpc('report_discussion', {
          p_post: post,
          p_comment: comment ?? null,
          p_reason: reason,
          p_detail: detail.trim(),
        })
        .throwOnError();
    },
    onSuccess: () => {
      setOpen(false);
      setDetail('');
      setReason('Spam');
      toast.success('Report submitted for moderator review');
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!submit.isPending) {
          submit.reset();
          setOpen(v);
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="text-xs inline-flex items-center gap-1 py-2"
          aria-label={comment ? 'Report comment' : 'Report post'}
        >
          <Flag size={14} />
          Report
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {comment ? 'comment' : 'post'}</DialogTitle>
          <DialogDescription>
            Community moderators can see your reason and details. Your account
            is kept out of the queue.
          </DialogDescription>
        </DialogHeader>
        <label>
          Reason
          <select
            className="block bg-background border rounded p-2 w-full"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          >
            {['Spam', 'Harassment', 'Unsafe content', 'Off topic', 'Other'].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </label>
        <Textarea
          maxLength={500}
          aria-label="Report details"
          placeholder="Additional context (optional)"
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
        />
        {submit.isError && (
          <p role="alert">
            Could not submit. Check your access or try again later.
          </p>
        )}
        <Button disabled={submit.isPending} onClick={() => submit.mutate()}>
          Submit report
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function ModerationQueue({ group, id }: { group: string; id: string }) {
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const client = useQueryClient();
  const reports = useQuery({
    queryKey: ['discussion-reports', id, group, closed],
    enabled: open,
    gcTime: 0,
    refetchOnMount: 'always',
    queryFn: async () =>
      (
        await supabase
          .rpc('discussion_reports', { p_group: group, p_closed: closed })
          .throwOnError()
      ).data,
  });
  const review = useMutation({
    mutationFn: async ({
      report,
      decision,
    }: {
      report: string;
      decision: 'dismiss' | 'lock';
    }) => {
      await supabase
        .rpc('resolve_discussion_report', {
          p_report: report,
          p_decision: decision,
        })
        .throwOnError();
    },
    onSuccess: async () => {
      await Promise.all(
        ['discussion-reports', 'community-posts'].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success('Report resolved');
    },
    onError: () => {
      toast.error('Could not resolve. Check your role and refresh the queue.');
      void reports.refetch();
    },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Shield className="size-4 mr-1" />
          Reports
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Moderation queue</DialogTitle>
          <DialogDescription>
            Review up to 100 reports. Locking stops new comments on the entire
            discussion.
          </DialogDescription>
        </DialogHeader>
        <JoinRequests group={group} id={id} />
        <div className="club-tabs">
          {['Open', 'Resolved'].map((v, i) => (
            <button
              key={v}
              aria-pressed={closed === !!i}
              onClick={() => setClosed(!!i)}
            >
              {v}
            </button>
          ))}
        </div>
        {reports.isFetching ? (
          <div
            className="club-skeleton"
            role="status"
            aria-label="Loading reports"
          />
        ) : reports.isError ? (
          <Button onClick={() => void reports.refetch()}>Retry reports</Button>
        ) : reports.data?.length ? (
          reports.data.map((row) => (
            <article
              className="border-t py-3 space-y-2 break-words"
              key={row.report_id}
            >
              <p className="club-label">
                {row.reply_id ? 'Comment' : 'Post'} · {row.reason}
              </p>
              <Link
                className="font-semibold underline"
                onClick={() => setOpen(false)}
                to={postLink(group, row.discussion_id)}
              >
                {row.headline}
              </Link>
              <blockquote className="border-l-2 pl-2 text-sm text-muted-foreground">
                {row.excerpt}
              </blockquote>
              {row.detail && <p className="text-sm">{row.detail}</p>}
              <p className="text-xs">
                {new Date(row.submitted_at).toLocaleString()}
              </p>
              {closed ? (
                <strong>
                  {row.decision === 'lock' ? 'Thread locked' : 'Dismissed'}
                </strong>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={review.isPending}
                    onClick={() =>
                      review.mutate({
                        report: row.report_id,
                        decision: 'dismiss',
                      })
                    }
                  >
                    Dismiss
                  </Button>
                  <Button
                    disabled={review.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          'Lock this discussion and resolve this report?',
                        )
                      )
                        review.mutate({
                          report: row.report_id,
                          decision: 'lock',
                        });
                    }}
                  >
                    Lock discussion
                  </Button>
                </div>
              )}
            </article>
          ))
        ) : (
          <p>No reports here.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
