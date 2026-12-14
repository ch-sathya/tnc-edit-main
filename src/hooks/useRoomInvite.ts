import { useEffect, useState } from 'react';
import { getRoomInvite, validInvite } from '@/lib/roomInvites';
import { useToast } from '@/hooks/use-toast';

export function useRoomInvite(actor?: string) {
  const { toast } = useToast();
  const [invite, setInvite] = useState<Awaited<ReturnType<typeof getRoomInvite>>>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!copiedCode) return;
    const timer = setTimeout(() => setCopiedCode(false), 2000);
    return () => clearTimeout(timer);
  }, [copiedCode]);

  useEffect(() => {
    if (!invite?.expires_at) return;
    const timer = setInterval(() => {
      if (!validInvite(invite)) setInvite(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [invite]);

  async function prepareInvite(roomId: string, owner: boolean) {
    if (!actor || generatingCode) return false;
    setGeneratingCode(true);
    setCopiedCode(false);
    setInvite(null);
    try {
      const result = await getRoomInvite(roomId, actor, owner);
      if (!result) {
        toast({ title: 'Ask the room owner for a new invitation.' });
        return false;
      }
      setInvite(result);
      return true;
    } catch {
      toast({ title: 'Could not prepare the invitation. Try again.', variant: 'destructive' });
      return false;
    } finally {
      setGeneratingCode(false);
    }
  }

  async function copyInviteCode() {
    if (!invite || !validInvite(invite)) {
      setInvite(null);
      return;
    }
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/collaborate/join?code=${invite.invite_code}`);
      setCopiedCode(true);
      toast({ title: 'Invite link copied' });
    } catch {
      toast({ title: 'Copy the link manually.', variant: 'destructive' });
    }
  }

  return { prepareInvite, copyInviteCode, generatingCode, copiedCode,
    inviteCode: invite?.invite_code ?? '', expires: invite?.expires_at };
}
