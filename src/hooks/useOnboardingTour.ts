import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
// Hook to manually restart the tour
export const useOnboardingTour = () => {
  const { user } = useAuth();

  const resetTour = async () => {
    if (!user) return;
    await supabase.from('profiles').update({ onboarding_completed: false }).eq('user_id', user.id);
    window.location.href = '/portfolio';
  };

  return { resetTour };
};
