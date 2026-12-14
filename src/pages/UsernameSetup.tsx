import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { safeRedirectPath, signInPath } from '@/lib/safeRedirect';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';

export default function UsernameSetup() {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const returnTo = safeRedirectPath(new URLSearchParams(location.search).get('redirect'));
  const normalizedUsername = username.trim().toLowerCase();
  const validUsername = /^[a-z0-9_-]{3,30}$/.test(normalizedUsername);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate(signInPath(returnTo), { replace: true });
    }
  }, [authLoading, user, navigate, returnTo]);

  useEffect(() => {
    let cancelled = false;

    if (!user || !validUsername) {
      setAvailable(null);
      setAvailabilityError(null);
      setChecking(false);
      return () => {
        cancelled = true;
      };
    }

    setChecking(true);
    setAvailable(null);
    setAvailabilityError(null);
    const timeoutId = window.setTimeout(async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('user_id')
          .eq('username', normalizedUsername)
          .maybeSingle();

        if (error) throw error;
        if (!cancelled) setAvailable(!data || data.user_id === user.id);
      } catch {
        if (!cancelled) {
          setAvailable(null);
          setAvailabilityError('Could not verify this username. Try again.');
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [normalizedUsername, user, validUsername]);

  const handleSkip = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_username_set: true })
        .eq('user_id', user.id);
      if (error) throw error;
      navigate(returnTo, { replace: true });
    } catch (error: unknown) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user || !validUsername || !available) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ 
          username: normalizedUsername,
          is_username_set: true,
          display_name: user.user_metadata?.full_name || normalizedUsername,
        })
        .eq('user_id', user.id);

      if (error) {
        if (error.code === '23505') {
          setAvailable(false);
          throw new Error('That username was just taken. Choose another one.');
        }
        throw error;
      }

      toast({
        title: 'Username set successfully!',
        description: `Your portfolio is now available at /in/${normalizedUsername}/`,
      });

      navigate(returnTo, { replace: true });
    } catch (error: unknown) {
      toast({
        title: 'Error setting username',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-md">
      <Card>
        <CardHeader className="text-center">
          <CardTitle>Choose Your Username</CardTitle>
          <CardDescription>
            Your username will be part of your portfolio URL and cannot be changed later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="text-muted-foreground text-sm">@</span>
                </div>
            <Input
                  id="username"
                  type="text"
                  placeholder="yourname"
                  value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="pl-8"
                  disabled={loading}
                  minLength={3}
                  maxLength={30}
                />
              </div>
              
              {username && (
                <div className="text-sm">
                  {checking && <span className="text-muted-foreground">Checking availability...</span>}
                  {!checking && availabilityError && <span className="text-destructive">{availabilityError}</span>}
                  {!checking && available === true && (
                    <span className="text-green-600">✓ Username available</span>
                  )}
                  {!checking && !availabilityError && available === false && (
                    <span className="text-red-600">✗ Username not available</span>
                  )}
                </div>
              )}
              
              <p className="text-xs text-muted-foreground">
                Your portfolio will be available at: yoursite.com/in/{normalizedUsername || 'yourname'}/
              </p>
            </div>

            <div className="text-xs text-muted-foreground space-y-1">
              <p>Username requirements:</p>
              <ul className="list-disc list-inside space-y-1 ml-2">
                  <li>3–30 characters long</li>
                <li>Only letters, numbers, hyphens, and underscores</li>
                <li>Cannot be changed once set</li>
              </ul>
            </div>

            <Button 
              type="submit" 
              className="w-full" 
              disabled={loading || !validUsername || !available || checking || !!availabilityError}
            >
              {loading ? 'Setting up...' : 'Create Portfolio'}
            </Button>

            <Button 
              type="button"
              variant="ghost"
              className="w-full"
              onClick={handleSkip}
              disabled={loading}
            >
              Skip for now
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}