import { acceptsPassword, passwordHint, passwordRules } from '@/lib/passwordPolicy';
import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Eye, EyeOff, ArrowLeft, CheckCircle, XCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { z } from 'zod';
import { safeRedirectPath, signInPath } from '@/lib/safeRedirect';

type AuthMode = 'login' | 'signup' | 'forgot-password';

// Validation schemas
const emailSchema = z.string().email('Please enter a valid email address');

export default function Auth() {
  const location = useLocation();
  const [mode, setMode] = useState<AuthMode>(() =>
    new URLSearchParams(location.search).get('mode') === 'signup' ? 'signup' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const returnTo = safeRedirectPath(new URLSearchParams(location.search).get('redirect'));

  useEffect(() => {
    if (!user || authLoading) return;

    let active = true;
    const redirectSignedInUser = async () => {
      try {
        const { data: profile, error } = await supabase
          .from('profiles')
          .select('username, is_username_set')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!active) return;
        if (error) {
          console.error('Error checking profile:', error);
          navigate(returnTo, { replace: true });
          return;
        }

        if (!profile || !profile.is_username_set) {
          navigate(`/setup-username?redirect=${encodeURIComponent(returnTo)}`, { replace: true });
        } else {
          navigate(returnTo, { replace: true });
        }
      } catch (error) {
        if (!active) return;
        console.error('Error checking profile:', error);
        navigate(returnTo, { replace: true });
      }
    };

    void redirectSignedInUser();
    return () => {
      active = false;
    };
  }, [user, authLoading, navigate, returnTo]);

  // Validate email on change
  useEffect(() => {
    if (email) {
      const result = emailSchema.safeParse(email);
      setEmailError(result.success ? null : result.error.issues[0].message);
    } else {
      setEmailError(null);
    }
  }, [email]);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate email
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      toast({
        title: "Invalid Email",
        description: emailResult.error.issues[0].message,
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      const redirectUrl = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: redirectUrl
      });

      if (error) throw error;

      setResetSent(true);
      toast({
        title: "Check your email",
        description: "We've sent you a password reset link.",
      });
    } catch {
      toast({
        title: "Error",
        description: "Could not send the reset email. Please try again later.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate email
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      toast({
        title: "Invalid Email",
        description: emailResult.error.issues[0].message,
        variant: "destructive",
      });
      return;
    }

    // Validate password for signup
    if (mode === 'signup') {
      if (!acceptsPassword(password)) {
        toast({
          title: "Weak Password",
          description: passwordHint,
          variant: "destructive",
        });
        return;
      }

      if (password !== confirmPassword) {
        toast({
          title: "Passwords Don't Match",
          description: "Please make sure your passwords match.",
          variant: "destructive",
        });
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
      } else if (mode === 'signup') {
        const redirectUrl = `${window.location.origin}${signInPath(returnTo)}`;
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectUrl
          }
        });

        if (error) throw error;

        toast({
          title: "Account created!",
          description: "Please check your email to verify your account.",
        });
      }
    } catch {
      toast({
        title: "Authentication Error",
        description: mode === 'login'
            ? 'Check your email and password, or request a password reset.'
            : 'Could not create the account. Check the details and try again.',
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const PasswordRequirement = ({ met, text }: { met: boolean; text: string }) => (
    <div className={`flex items-center gap-2 text-xs ${met ? 'text-green-500' : 'text-muted-foreground'}`}>
      {met ? (
        <CheckCircle className="h-3 w-3" />
      ) : (
        <XCircle className="h-3 w-3" />
      )}
      {text}
    </div>
  );

  // Forgot Password View
  if (mode === 'forgot-password') {
    return (
      <div className="tnc-access min-h-[100dvh] flex flex-col items-center justify-center gap-6 px-4 py-8">
      <Link to="/" className="flex items-center gap-2 text-xl font-semibold tracking-tight"><img src="/favicon.svg" alt="" width="40" height="40"/>The Night Club</Link>
        <Card key={mode} className="w-full max-w-[26rem] rounded-2xl border-border/80 shadow-xl">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold">Reset Password</CardTitle>
            <CardDescription>
              {resetSent
                ? "Check your email for the reset link."
                : "Enter your email to receive a password reset link."
              }
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!resetSent ? (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email" autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value.trim())}
                    placeholder="Enter your email"
                    required
                    className={emailError ? 'border-destructive' : ''}
                  />
                  {emailError && (
                    <p className="text-xs text-destructive">{emailError}</p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={loading || !!emailError}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Send Reset Link
                </Button>
              </form>
            ) : (
              <div className="text-center space-y-4">
                <p className="text-muted-foreground">
                  If an account exists for {email}, you'll receive an email shortly.
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setResetSent(false);
                    setMode('login');
                  }}
                  className="w-full"
                >
                  Back to Sign In
                </Button>
              </div>
            )}

            {!resetSent && (
              <div className="mt-4 text-center">
                <Button
                  variant="link"
                  onClick={() => setMode('login')}
                  className="text-sm"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Sign In
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="tnc-access min-h-[100dvh] flex flex-col items-center justify-center gap-6 px-4 py-8">
      <Link to="/" className="flex items-center gap-2 text-xl font-semibold tracking-tight"><img src="/favicon.svg" alt="" width="40" height="40"/>The Night Club</Link>
      <Card key={mode} className="w-full max-w-[26rem] rounded-2xl border-border/80 shadow-xl">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </CardTitle>
          <CardDescription>
            {mode === 'login'
              ? 'Continue to your projects and communities.'
              : 'Build projects, join discussions and code together.'
            }
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAuth} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email" autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value.trim())}
                placeholder="Enter your email"
                required
                className={emailError ? 'border-destructive' : ''}
              />
              {emailError && (
                <p className="text-xs text-destructive">{emailError}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password" autoComplete={mode==="signup"?"new-password":"current-password"}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-auto p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>

              {/* Password requirements for signup */}
              {mode === 'signup' && password && (
                <div className="space-y-1 pt-1">
                  {passwordRules.map(rule => (
                    <PasswordRequirement key={rule.text} text={rule.text} met={rule.met(password)} />
                  ))}
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <Input
                  id="confirmPassword" autoComplete="new-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your password"
                  required
                  className={confirmPassword && password !== confirmPassword ? 'border-destructive' : ''}
                />
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-xs text-destructive">Passwords do not match</p>
                )}
              </div>
            )}

            {mode === 'login' && (
              <div className="text-right">
                <Button
                  type="button"
                  variant="link"
                  className="text-sm p-0 h-auto"
                  onClick={() => setMode('forgot-password')}
                >
                  Forgot password?
                </Button>
              </div>
            )}

            {mode === 'signup' && (
              <p className="text-sm text-muted-foreground">
                Before creating an account, read the <a href="/terms" className="underline">Terms &amp; Conditions</a>
                {' '}and <a href="/privacy" className="underline">Privacy Policy</a>.
              </p>
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={loading || !!emailError || (mode === 'signup' && !acceptsPassword(password))}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </Button>
          </form>

          <div className="mt-4 text-center">
            <Button
              variant="link"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
              }}
              className="text-sm"
            >
              {mode === 'login'
                ? "Don't have an account? Sign up"
                : "Already have an account? Sign in"
              }
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}