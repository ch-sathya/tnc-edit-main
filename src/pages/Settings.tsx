import {AccountMfa} from '@/components/AccountMfa';
import PreferenceTransfer from '@/components/PreferenceTransfer';
import {useTheme} from 'next-themes';
import ReadingSettings from '@/components/ReadingSettings';
import { useBadgePreferences } from '@/hooks/useBadgePreferences';
import { useRouteTab } from '@/hooks/useRouteTab';
import { acceptsPassword, passwordHint } from '@/lib/passwordPolicy';
import { ProfileVisibility } from '@/components/ProfileVisibility';
import { informationLinks } from '@/config/information';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navigation from '@/components/Navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { User, Bell, Shield, Palette, Loader2, AlertTriangle } from 'lucide-react';
import { PhotoUpload } from '@/components/PhotoUpload';
import { useOnboardingTour } from '@/hooks/useOnboardingTour';

const Settings = () => {
  const { user } = useAuth();
  const {theme,setTheme}=useTheme();
  const { profile, refresh } = useProfile();
  const { resetTour } = useOnboardingTour();
  const { toast } = useToast();
  const routeTab = useRouteTab(['account', 'notifications', 'privacy', 'appearance']);
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const badges = useBadgePreferences(user?.id);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Delete account state
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const handleAvatarChange = async (url: string) => {
    if (!user) throw new Error('Sign in required');
    const { error } = await supabase.from('profiles')
      .update({ avatar_url: url || null })
      .eq('user_id', user.id)
      .select('user_id')
      .single();
    if (error) throw error;
    await refresh();
  };

  const handlePasswordChange = async () => {
    if (newPassword !== confirmNewPassword) {
      toast({ title: 'Passwords do not match', variant: 'destructive' });
      return;
    }

    if (!acceptsPassword(newPassword)) {
      toast({ title: passwordHint, variant: 'destructive' });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      
      toast({ title: 'Password updated successfully' });
      setNewPassword('');
      setConfirmNewPassword('');
    } catch {
      toast({ title: 'Password update failed. Sign in again and retry.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') {
      toast({ title: 'Please type DELETE to confirm', variant: 'destructive' });
      return;
    }

    setIsDeleting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        toast({ title: 'Session expired. Please log in again.', variant: 'destructive' });
        navigate('/auth');
        return;
      }

      const response = await supabase.functions.invoke('delete-account', {
        headers: {
          Authorization: `Bearer ${session.access_token}`
        }
      });

      if (response.error) {
        throw new Error(response.error.message || 'Failed to delete account');
      }

      const result = response.data;
      
      if (!result.success) {
        throw new Error(result.error || 'Failed to delete account');
      }

      // Sign out locally
      await supabase.auth.signOut();
      
      toast({ title: 'Account deleted successfully' });
      navigate('/');
    } catch {
      toast({
        title: 'Could not confirm account deletion',
        description: 'Contact support before retrying. Some records may already have been removed.',
        variant: 'destructive'
      });
    } finally {
      setIsDeleting(false);
      setShowDeleteDialog(false);
      setDeleteConfirmText('');
    }
  };

  return (
    <>
      <Navigation />
      <div className="min-h-screen bg-transparent">
        <div className="container mx-auto py-8 px-4 max-w-4xl">
          <h1 className="text-3xl font-bold text-foreground mb-8">Settings</h1>

          <Tabs {...routeTab} className="space-y-6">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="account" className="flex items-center gap-2">
                <User className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Account</span>
              </TabsTrigger>
              <TabsTrigger value="notifications" className="flex items-center gap-2">
                <Bell className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Notifications</span>
              </TabsTrigger>
              <TabsTrigger value="privacy" className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Privacy</span>
              </TabsTrigger>
              <TabsTrigger value="appearance" className="flex items-center gap-2">
                <Palette className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Appearance</span>
              </TabsTrigger>
            </TabsList>

            {/* Account Settings */}
            <TabsContent value="account" className="space-y-6">
              {user && import.meta.env.VITE_ACCOUNT_MFA==="true" && <AccountMfa key={user.id} id={user.id}/>}
              <Card>
                <CardHeader>
                  <CardTitle>Profile Picture</CardTitle>
                  <CardDescription>Update your profile photo</CardDescription>
                </CardHeader>
                <CardContent>
                  <PhotoUpload
                    currentAvatar={profile?.avatar_url || ''}
                    onAvatarChange={handleAvatarChange}
                    userName={profile?.display_name || profile?.username}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Account Information</CardTitle>
                  <CardDescription>Your basic account details</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input value={user?.email || ''} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-2">
                    <Label>Username</Label>
                    <Input value={profile?.username || ''} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-2">
                    <Label>Display Name</Label>
                    <Input value={profile?.display_name || ''} disabled className="bg-muted" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    To update your profile information, visit the Portfolio page.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Change Password</CardTitle>
                  <CardDescription>{passwordHint}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">New Password</Label>
                    <Input
                      id="newPassword"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password (min 8 characters)"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmNewPassword">Confirm New Password</Label>
                    <Input
                      id="confirmNewPassword"
                      type="password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Confirm new password"
                    />
                  </div>
                  <Button onClick={handlePasswordChange} disabled={loading}>
                    {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Update Password
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Notification Settings */}
            <TabsContent value="notifications" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Notification bell</CardTitle>
                  <CardDescription>
                    Choose which unread items count toward the bell badge for this account in this browser.
                    All items stay in your inbox. Email alerts and browser push are unavailable.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {([['message', 'Messages'], ['room_invite', 'Room invites']] as const).map(([type, label]) => (
                    <div key={type} className="flex items-center justify-between">
                      <Label htmlFor={type}>{label}</Label>
                      <Switch id={type} checked={badges.enabled(type)} disabled={!user}
                        onCheckedChange={checked => badges.setEnabled(type, checked)} />
                    </div>
                  ))}
                  <Button variant="outline" onClick={() => navigate('/notifications')}>Open inbox</Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Privacy Settings */}
            <TabsContent value="privacy" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Profile Visibility</CardTitle>
                  <CardDescription>Control who can see your profile</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {user && typeof profile?.is_public === 'boolean'
                    ? <ProfileVisibility key={user.id} userId={user.id} initial={profile.is_public} />
                    : <p role="status">Profile visibility unavailable. Reload to try again.</p>}
                </CardContent>
              </Card>

              <Card className="border-destructive/50">
                <CardHeader>
                  <CardTitle className="text-destructive flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5" />
                    Danger Zone
                  </CardTitle>
                  <CardDescription>Irreversible actions</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Save a copy of your work before deleting your account. Other people’s copies and provider backups may remain.
                  </p>
                  <Button 
                    variant="destructive" 
                    onClick={() => setShowDeleteDialog(true)}
                  >
                    Delete Account
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Appearance Settings */}
            <TabsContent value="appearance" className="space-y-6">
              {user && <ReadingSettings id={user.id}/> }
              {user && <PreferenceTransfer key={user.id} id={user.id}/>}
              <Card>
                <CardHeader>
                  <CardTitle>Theme</CardTitle>
                  <CardDescription>Choose the appearance for this browser. Code rooms keep their dark editor.</CardDescription>
                  <div className="club-tabs">{['Dark','Light','System'].map(mode=><button key={mode} aria-pressed={theme===mode.toLowerCase()} onClick={()=>setTheme(mode.toLowerCase())}>{mode}</button>)}</div>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Quick guide</CardTitle>
                  <CardDescription>Replay the short walkthrough of your portfolio.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-3">
                  <Button variant="outline" onClick={resetTour}>Restart guide</Button>
                  {informationLinks.map(({ label, href }) => (
                    <Button key={href} variant="ghost" onClick={() => navigate(href)}>{label}</Button>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Delete Account Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Delete Account Permanently
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 text-sm text-muted-foreground">
              <p>
                This action <strong>cannot be undone</strong>. It requests deletion of your account and linked records. If you see an error, contact support before retrying.
              </p>
              <div className="pt-2">
                <Label htmlFor="deleteConfirm" className="text-foreground">
                  Type <strong>DELETE</strong> to confirm:
                </Label>
                <Input
                  id="deleteConfirm"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
                  placeholder="DELETE"
                  className="mt-2"
                  autoComplete="off"
                />
              </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAccount}
              disabled={deleteConfirmText !== 'DELETE' || isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete Account'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default Settings;