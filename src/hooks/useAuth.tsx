import { useState, useEffect } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export const useAuth = () => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    const apply = (current: Session | null) => {
      if (!active) return;
      setSession(current);
      setUser(current?.user ?? null);
      setLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_, current) => {
        receivedEvent = true;
        apply(current);
      }
    );

    // An older session lookup must never undo a newer sign-out or account change.
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!receivedEvent) apply(error ? null : data.session);
    }).catch(() => {
      if (!receivedEvent) apply(null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('Error signing out:', error);
    }
  };

  return {
    user,
    session,
    loading,
    signOut,
    isAuthenticated: !!user
  };
};