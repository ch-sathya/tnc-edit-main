import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useReading } from '@/hooks/useReading';
import { portablePreferences, readPreferences } from '@/lib/preferenceTransfer';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export default function PreferenceTransfer({ id }: { id: string }) {
  const { prefs, update } = useReading(id);
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ReturnType<
    typeof readPreferences
  > | null>(null);
  const enabled = import.meta.env.VITE_FEED_BACKUP === 'true';
  const copy = useQuery({
    enabled,
    queryKey: ['feed-backup', id],
    queryFn: async () => {
      const { error, data } = await supabase
        .from('feed_backups')
        .select('preferences,revision,saved_at')
        .eq('user_id', id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async (remove: boolean) => {
      const row = copy.data;
      const table = supabase.from('feed_backups');
      if (remove && !row) throw new Error('No backup');
      const result = row
        ? await (
            remove
              ? table.delete()
              : table.update({ preferences: portablePreferences(prefs) })
          )
            .eq('user_id', id)
            .eq('revision', row.revision)
            .select('revision')
            .single()
        : await table.insert({
            user_id: id,
            preferences: portablePreferences(prefs),
          });
      if (result.error) throw result.error;
    },
    onSuccess: (_, remove) =>
      toast.success(remove ? 'Backup deleted' : 'Backup saved'),
    onError: () =>
      toast.error(
        'Could not update this backup. Check the latest copy and try again.',
      ),
    onSettled: async () => {
      await copy.refetch();
    },
  });
  function download() {
    try {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(portablePreferences(prefs))], {
          type: 'application/json',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = 'night-club-preferences.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Could not export preferences');
    }
  }
  function offer(value: unknown) {
    try {
      setPreview(readPreferences(value));
    } catch {
      setPreview(null);
      toast.error('Invalid preference file');
    }
  }
  return (
    <section className="club-box space-y-3">
      <h2 className="font-semibold text-xl">Move feed preferences</h2>
      <p className="text-sm text-muted-foreground">
        Transfer layout, personalization, topics, publisher lists and muted
        keywords. Saved items, history, drafts and account details stay on this
        device.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={download}>
          Export preferences
        </Button>
        <Button variant="outline" onClick={() => input.current?.click()}>
          Import preferences
        </Button>
        <input
          className="hidden"
          type="file"
          accept=".json,application/json"
          aria-label="Preference file"
          ref={input}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            setPreview(null);
            try {
              if (file.size > 1024 * 1024) throw new Error();
              offer(JSON.parse(await file.text()));
            } catch {
              toast.error('Choose a valid preference file under 1 MB');
            }
          }}
        />
      </div>
      {enabled && (
        <div className="border-t pt-3 space-y-3">
          <p className="text-sm">
            {copy.isError
              ? 'Backup unavailable'
              : copy.isLoading
                ? 'Checking backup…'
                : copy.data
                  ? 'Account backup · ' +
                    new Date(copy.data.saved_at).toLocaleString()
                  : 'No account backup yet'}
          </p>
          {copy.isError ? (
            <Button onClick={() => copy.refetch()}>Retry backup</Button>
          ) : (
            <div className="flex gap-2 flex-wrap">
              <Button
                disabled={copy.isFetching || save.isPending}
                onClick={() => {
                  if (
                    !copy.data ||
                    confirm('Replace the existing account backup?')
                  )
                    save.mutate(false);
                }}
              >
                Back up now
              </Button>
              {copy.data && (
                <>
                  <Button
                    variant="outline"
                    disabled={save.isPending}
                    onClick={() => offer(copy.data?.preferences)}
                  >
                    Restore backup
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={save.isPending}
                    onClick={() => {
                      if (confirm('Delete this account backup?'))
                        save.mutate(true);
                    }}
                  >
                    Delete backup
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {preview && (
        <div
          className="border-t pt-3 space-y-2"
          role="region"
          aria-label="Review preferences"
        >
          <p className="text-sm">
            Replace settings on this device with{' '}
            {preview.compact ? 'compact' : 'standard'} layout, personalization{' '}
            {preview.personalized ? 'on' : 'off'}, {preview.interests.length}{' '}
            topics, {preview.sources.length} followed publishers,{' '}
            {preview.muted.length} muted publishers and{' '}
            {preview.keywords.length} muted keywords?
          </p>
          <Button
            onClick={() => {
              if (update(preview) === false) {
                toast.error('Local storage unavailable');
                return;
              }
              setPreview(null);
              toast.success('Preferences applied');
            }}
          >
            Apply preferences
          </Button>
          <Button variant="ghost" onClick={() => setPreview(null)}>
            Cancel
          </Button>
        </div>
      )}
    </section>
  );
}
