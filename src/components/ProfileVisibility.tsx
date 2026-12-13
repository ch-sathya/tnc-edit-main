import { useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

export function ProfileVisibility({ userId, initial }: { userId: string; initial: boolean }) {
  const [visible, setVisible] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function update(next: boolean) {
    setSaving(true);
    setMessage('');
    try {
      const { data, error } = await supabase.from('profiles')
        .update({ is_public: next }).eq('user_id', userId).select('is_public').single();
      if (error || data?.is_public !== next) throw new Error();
      setVisible(data.is_public);
      setMessage(next ? 'Your profile is public.' : 'Your profile is private.');
    } catch {
      setMessage('Could not confirm the change. Reload to check your profile visibility.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label htmlFor="public-profile">Public profile</Label>
        <Switch id="public-profile" aria-describedby="visibility-help" checked={visible}
          onCheckedChange={update} disabled={saving} />
      </div>
      <p id="visibility-help" className="text-sm text-muted-foreground">
        Turn this off to hide your profile from others. Published projects, posts and shared links have separate visibility.
      </p>
      <p className="text-sm" role="status">{saving ? 'Saving…' : message}</p>
    </div>
  );
}
