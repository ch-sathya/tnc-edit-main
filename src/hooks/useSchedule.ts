import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export function useSchedule(group: string) {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ['scheduled-posts', user?.id, group];
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const add = useMutation({
    mutationFn: async (post: {
      title: string;
      content?: string;
      flair_id?: string;
      publish_at: string;
    }) => {
      const { error } = await supabase
        .from('scheduled_posts')
        .insert({ ...post, group_id: group });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  return { key, refresh, add };
}
