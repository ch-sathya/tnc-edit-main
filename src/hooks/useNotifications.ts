import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export const notificationKey = (owner?: string) => ['notifications', owner] as const;

export function useNotifications(owner?: string) {
  const client = useQueryClient();
  const { toast } = useToast();
  const queryKey = notificationKey(owner);
  const query = useQuery({
    queryKey,
    enabled: Boolean(owner),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!owner) throw new Error('Sign in required');
      const { data, error } = await supabase.from('notifications').select('*')
        .eq('user_id', owner).order('created_at', { ascending: false }).limit(50)
        .abortSignal(signal);
      if (error) throw error;
      return data;
    },
  });

  async function change(action: 'read' | 'delete', id?: string) {
    if (!owner) return;
    try {
      const table = supabase.from('notifications');
      const operation = action === 'read' ? table.update({ read: true }) : table.delete();
      const scoped = operation.eq('user_id', owner);
      if (id !== undefined) scoped.eq('id', id);
      else if (action === 'read') scoped.eq('read', false);
      const { data, error } = await scoped.select('id');
      if (error || !data?.length || (id !== undefined && data[0].id !== id)) {
        throw new Error('Change unconfirmed');
      }
      await client.invalidateQueries({ queryKey });
      if (id === undefined) {
        toast({ title: action === 'read' ? 'Notifications marked as read' : 'Notifications cleared' });
      }
    } catch {
      toast({ title: 'Could not update notifications. Please try again.', variant: 'destructive' });
    }
  }

  const notifications = query.data ?? [];
  return {
    notifications,
    unreadCount: notifications.filter(row => !row.read).length,
    loading: query.isLoading,
    failed: query.isError,
    retry: () => void query.refetch(),
    markAsRead: (id: string) => change('read', id),
    markAllAsRead: () => change('read'),
    deleteNotification: (id: string) => change('delete', id),
    clearAll: () => change('delete'),
  };
}
