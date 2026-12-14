import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
export const useProjectFavorite = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchFavoriteIds = async () => {
      const { data } = await supabase
        .from('project_favorites')
        .select('project_id')
        .eq('user_id', user.id);

      setFavoriteIds(new Set(data?.map(f => f.project_id) || []));
      setLoading(false);
    };

    fetchFavoriteIds();
  }, [user]);

  const toggleFavorite = async (projectId: string) => {
    if (!user) {
      toast({ title: 'Sign in required', description: 'Please sign in to favorite projects.' });
      return;
    }

    const isFavorited = favoriteIds.has(projectId);

    try {
      if (isFavorited) {
        await supabase
          .from('project_favorites')
          .delete()
          .eq('user_id', user.id)
          .eq('project_id', projectId);

        setFavoriteIds(prev => {
          const newSet = new Set(prev);
          newSet.delete(projectId);
          return newSet;
        });
        toast({ title: 'Removed from favorites' });
      } else {
        await supabase
          .from('project_favorites')
          .insert({ user_id: user.id, project_id: projectId });

        setFavoriteIds(prev => new Set([...prev, projectId]));
        toast({ title: 'Added to favorites' });
      }
    } catch (error) {
      console.error('Error toggling favorite:', error);
      toast({ title: 'Error', description: 'Failed to update favorite.', variant: 'destructive' });
    }
  };

  const isFavorite = (projectId: string) => favoriteIds.has(projectId);

  return { toggleFavorite, isFavorite, loading };
};
