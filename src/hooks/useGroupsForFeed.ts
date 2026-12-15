import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export function useGroupsForFeed(id: string) {
  return useQuery({
    queryKey: ['communityGroups','list','feed',id],
    queryFn: async () => {
      const memberships = id
        ? await supabase
            .from('group_memberships')
            .select('group_id')
            .eq('user_id', id)
            .throwOnError()
        : null;
      const joined = new Set(memberships?.data.map((row) => row.group_id));
      const { data } = await supabase
        .from('community_groups')
        .select('id,name,is_private,member_count')
        .order('member_count', { ascending: false })
        .throwOnError();
      return data
        .filter((g) => g.is_private === false || joined.has(g.id))
        .map((g) => ({ ...g, joined: joined.has(g.id) }));
    },
  });
}
