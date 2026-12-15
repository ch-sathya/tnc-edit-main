import {
  blankDraft,
  readDrafts,
  pollError,
  validSchedule,
  type Draft,
} from '@/lib/postDrafts';
import { useSchedule } from '@/hooks/useSchedule';
import { useAuth } from '@/hooks/useAuth';
import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { Loader2, Send } from 'lucide-react';
import { useCreatePost, useGroupFlairs } from '@/hooks/useCommunityPosts';
import { toast } from 'sonner';

interface CreatePostModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
}

const CreatePostModal: React.FC<CreatePostModalProps> = ({
  open,
  onOpenChange,
  groupId,
}) => {
  const { user } = useAuth();
  const draftKey = user ? 'tnc:post:' + user.id + ':' + groupId : '';
  const [preview, setPreview] = useState(false);
  const enabled = import.meta.env.VITE_COMMUNITY_PUBLISHING === 'true';
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draft, setDraft] = useState(blankDraft);
  const { title, content, flairId, choices, mode, days, when } = draft;
  const patch = (change: Partial<Draft>) =>
    setDraft((d) => ({ ...d, ...change }));
  const createPost = useCreatePost();
  const schedule = useSchedule(groupId);
  const busy = createPost.isPending || schedule.add.isPending;
  const { data: flairs } = useGroupFlairs(groupId);
  const problem =
    mode !== 'Post' && !enabled
      ? 'This draft requires publishing features that are unavailable here.'
      : mode === 'Poll'
        ? pollError(choices)
        : mode === 'Schedule' && !validSchedule(when)
          ? 'Choose a future time within 90 days.'
          : null;
  React.useEffect(() => {
    if (!open || !draftKey) return;
    setPreview(false);
    try {
      const saved = readDrafts(sessionStorage.getItem(draftKey));
      setDrafts(saved);
      setDraft(saved[0] ?? blankDraft());
    } catch {
      toast.error('Draft storage unavailable');
    }
  }, [open, draftKey]);
  const write = (next: Draft[]) => {
    if (next.length) sessionStorage.setItem(draftKey, JSON.stringify(next));
    else sessionStorage.removeItem(draftKey);
    setDrafts(next);
  };
  const remaining = () => drafts.filter((d) => d.id !== draft.id);
  const saveDraft = () => {
    try {
      write([
        { ...draft, id: draft.id || crypto.randomUUID() },
        ...remaining(),
      ]);
      toast.success('Draft saved for this tab');
      onOpenChange(false);
    } catch {
      toast.error('Could not save this draft. Check browser storage.');
    }
  };
  function discard() {
    if (!confirm('Delete this saved draft?')) return;
    try {
      write(remaining());
      setDraft(blankDraft());
      setPreview(false);
    } catch {
      toast.error('Unable to delete draft');
    }
  }
  const handleSubmit = async () => {
    if (!title.trim() || busy || problem) return;
    if (mode === 'Schedule' && !validSchedule(when)) {
      toast.error('Choose a future time within 90 days.');
      return;
    }
    const post = {
      title: title.trim(),
      content: content.trim() || undefined,
      flair_id: flairId || undefined,
    };
    try {
      if (mode === 'Schedule')
        await schedule.add.mutateAsync({
          ...post,
          publish_at: new Date(when).toISOString(),
        });
      else
        await createPost.mutateAsync({
          ...post,
          group_id: groupId,
          ...(mode === 'Poll'
            ? { poll_choices: choices.map((c) => c.trim()), poll_days: days }
            : {}),
        });
      if (draft.id)
        try {
          write(remaining());
        } catch {
          toast.warning('Please remove the saved draft manually.');
        }
      toast.success(mode === 'Schedule' ? 'Post scheduled' : 'Post created!');
      setDraft(blankDraft());
      onOpenChange(false);
    } catch {
      toast.error(
        mode === 'Schedule'
          ? 'Could not schedule post. Check the time and your membership.'
          : 'Failed to create post',
      );
    }
  };
  return (
    <Dialog open={open} onOpenChange={busy ? undefined : onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto grid-cols-[minmax(0,1fr)]">
        <DialogHeader>
          <DialogTitle>Create Post</DialogTitle>
          <DialogDescription>
            Drafts are private to this account and group in this tab. Closing
            the tab clears them.
          </DialogDescription>
        </DialogHeader>
        {drafts.length > 0 && (
          <div className="flex items-center gap-2">
            <select
              aria-label="Saved drafts in this tab"
              className="min-w-0 flex-1 rounded-lg bg-background border p-2 text-sm"
              value={draft.id}
              disabled={busy}
              onChange={(e) => {
                const saved =
                  drafts.find((d) => d.id === draft.id) ?? blankDraft();
                if (
                  JSON.stringify(draft) !== JSON.stringify(saved) &&
                  !confirm('Discard unsaved edits and switch drafts?')
                )
                  return;
                setDraft(
                  drafts.find((d) => d.id === e.target.value) ?? blankDraft(),
                );
                setPreview(false);
              }}
            >
              <option value="">+ New post</option>
              {drafts.map((d, i) => (
                <option key={d.id} value={d.id}>
                  Draft {i + 1} · {d.title || d.content.slice(0, 40) || d.mode}
                </option>
              ))}
            </select>
            {draft.id && (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={discard}
              >
                Delete draft
              </Button>
            )}
          </div>
        )}
        {enabled && !preview && (
          <div className="flex gap-2">
            {(['Post', 'Poll', 'Schedule'] as const).map((m) => (
              <Button
                key={m}
                size="sm"
                variant={mode === m ? 'secondary' : 'outline'}
                aria-pressed={mode === m}
                onClick={() => patch({ mode: m })}
              >
                {m === 'Post' ? 'Text' : m}
              </Button>
            ))}
          </div>
        )}
        <div className="club-tabs">
          {['Write', 'Preview'].map((tab) => (
            <button
              key={tab}
              aria-pressed={preview === (tab === 'Preview')}
              onClick={() => setPreview(tab === 'Preview')}
            >
              {tab}
            </button>
          ))}
        </div>
        {preview ? (
          <article className="club-box break-words">
            <h3 className="font-semibold mb-2">{title || 'Untitled'}</h3>
            <p className="whitespace-pre-wrap">{content}</p>
          </article>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="post-title">Title</Label>
              <Input
                id="post-title"
                placeholder="An interesting title..."
                value={title}
                onChange={(e) => patch({ title: e.target.value })}
                maxLength={300}
              />
              <p className="text-xs text-muted-foreground text-right">
                {title.length}/300
              </p>
            </div>

            {flairs && flairs.length > 0 && (
              <div className="space-y-2">
                <Label>Flair (optional)</Label>
                <Select
                  value={flairId}
                  onValueChange={(flairId) => patch({ flairId })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a flair" />
                  </SelectTrigger>
                  <SelectContent>
                    {flairs.map((flair) => (
                      <SelectItem key={flair.id} value={flair.id}>
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: flair.color }}
                          />
                          {flair.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="post-content">Content (optional)</Label>
              <Textarea
                id="post-content"
                placeholder="Share your thoughts..."
                value={content}
                onChange={(e) => patch({ content: e.target.value })}
                className="min-h-[150px] resize-y"
              />
              <p className="text-xs text-muted-foreground text-right">
                {content.trim() ? content.trim().split(/\s+/).length : 0} words
                · {content.length.toLocaleString()} characters
              </p>
            </div>
          </div>
        )}
        {enabled && mode === 'Poll' && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Poll options</legend>
            {choices.map((c, i) =>
              preview ? (
                <p key={i} className="rounded-lg p-2 border break-words">
                  {c || 'Empty option'}
                </p>
              ) : (
                <div className="flex gap-1" key={i}>
                  <Input
                    aria-label={'Option ' + (i + 1)}
                    placeholder={'Option ' + (i + 1)}
                    value={c}
                    maxLength={80}
                    onChange={(e) =>
                      patch({
                        choices: choices.map((v, j) =>
                          j === i ? e.target.value : v,
                        ),
                      })
                    }
                  />
                  {choices.length > 2 && (
                    <Button
                      variant="ghost"
                      aria-label={'Remove option ' + (i + 1)}
                      onClick={() =>
                        patch({ choices: choices.filter((_, j) => j !== i) })
                      }
                    >
                      ×
                    </Button>
                  )}
                </div>
              ),
            )}
            {!preview && choices.length < 6 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => patch({ choices: [...choices, ''] })}
              >
                Add option
              </Button>
            )}
            <label className="block text-sm">
              Voting period{' '}
              <select
                className="bg-background rounded-lg border p-2"
                value={days}
                disabled={preview}
                onChange={(e) => patch({ days: Number(e.target.value) })}
              >
                {[1, 3, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'day' : 'days'}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        )}
        {enabled && mode === 'Schedule' && (
          <label className="text-sm">
            Publish at · {Intl.DateTimeFormat().resolvedOptions().timeZone}
            <Input
              type="datetime-local"
              aria-label="Publish at"
              value={when}
              disabled={preview}
              onChange={(e) => patch({ when: e.target.value })}
            />
            <span className="text-xs text-muted-foreground">
              Leaving the group cancels pending posts.
            </span>
          </label>
        )}
        {problem && (
          <p role="status" className="text-xs text-muted-foreground">
            {problem}
          </p>
        )}
        <DialogFooter className="gap-2">
          {draftKey && (
            <Button
              variant="outline"
              disabled={busy || (!title && !content && !choices.some(Boolean))}
              onClick={saveDraft}
            >
              Save draft
            </Button>
          )}
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!title.trim() || busy || !!problem}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-2" />
            )}
            {mode === 'Schedule'
              ? 'Schedule post'
              : mode === 'Poll'
                ? 'Publish poll'
                : 'Post'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CreatePostModal;
