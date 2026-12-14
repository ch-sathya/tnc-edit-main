import { z } from 'zod';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Loader2, Users, Lock, ArrowLeft } from 'lucide-react';
import Navigation from '@/components/Navigation';

const roomSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  is_private: z.boolean(),
  max_participants: z.number().int().nullable(),
  participant_count: z.number().int().nonnegative(),
});
type RoomInfo = z.infer<typeof roomSchema>;
const failure = z.object({
  success: z.literal(false),
  error: z.enum(['Invalid invite code', 'Invite code has expired',
    'Invite code has reached maximum uses', 'Room no longer exists',
    'Room is at maximum capacity', 'Sign in required']),
});
const previewSchema = z.union([failure, z.object({ success: z.literal(true), room: roomSchema })]);
const joinedSchema = z.union([failure, z.object({
  success: z.literal(true), room_id: z.uuid(), already_member: z.boolean(),
})]);

export default function JoinRoom() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [inviteCode, setInviteCode] = useState(searchParams.get('code') || '');
  const [loading, setLoading] = useState(false);
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [validating, setValidating] = useState(false);

  const request = useRef(0);
  const invalidatePreview = useCallback(() => { request.current++; }, []);
  const validateInviteCode = useCallback(async (code: string) => {
    if (!/^\d{8}$/.test(code)) return;
    const current = ++request.current;
    setRoomInfo(null);
    setValidating(true);
    try {
      // Use secure server-side validation function
      const { data, error } = await supabase
        .rpc('validate_and_use_invite_code', { invite_code_input: code });

      if (current !== request.current) return;
      if (error) {
        toast({
          title: "Error",
          description: "Failed to validate invite code.",
          variant: "destructive"
        });
        return;
      }

      const result = previewSchema.parse(data);
      if (result.success === false) {
        toast({ title: 'Invalid Code', description: result.error, variant: 'destructive' });
        return;
      }
      setRoomInfo(result.room);
    } catch {
      if (current !== request.current) return;
      toast({
        title: "Error",
        description: "An unexpected error occurred.",
        variant: "destructive"
      });
    } finally {
      if (current === request.current) setValidating(false);
    }
  }, [toast]);

  useEffect(() => {
    const raw = searchParams.get('code') ?? '';
    const code = /^\d{8}$/.test(raw) ? raw : '';
    setInviteCode(code);
    setRoomInfo(null);
    setValidating(false);
    if (user?.id && code) void validateInviteCode(code);
    return invalidatePreview;
  }, [searchParams, user?.id, validateInviteCode, invalidatePreview]);

  const handleJoinRoom = async () => {
    if (!user) {
      toast({
        title: "Sign in required",
        description: "Please sign in to join a room.",
        variant: "destructive"
      });
      const target = "/collaborate/join" + (/^\d{8}$/.test(inviteCode) ? "?code=" + inviteCode : "");
      navigate("/auth?redirect=" + encodeURIComponent(target));
      return;
    }

    if (!roomInfo && inviteCode.length === 8) {
      await validateInviteCode(inviteCode);
      return;
    }

    if (!roomInfo) {
      toast({
        title: "Invalid Code",
        description: "Please enter a valid 8-digit invite code.",
        variant: "destructive"
      });
      return;
    }

    setLoading(true);
    try {
      // Use secure server-side join function
      const { data, error } = await supabase
        .rpc('join_room_with_invite_code', { 
          invite_code_input: inviteCode,
          joining_user_id: user.id
        });

      if (error) {
        throw new Error('Failed to join room');
      }

      const result = joinedSchema.parse(data);
      if (result.success === false) {
        setRoomInfo(null);
        toast({ title: 'Failed to Join', description: result.error, variant: 'destructive' });
        return;
      }
      if (result.room_id !== roomInfo.id) throw new Error('Room changed');
      toast({
        title: result.already_member ? "Welcome back!" : "Joined!",
        description: result.already_member 
          ? `You're already a member of ${roomInfo.name}`
          : `You have joined ${roomInfo.name}`
      });

      navigate(`/collaborate/${result.room_id}`);
    } catch {
      setRoomInfo(null);
      toast({
        title: "Error",
        description: "Failed to join room. Please try again.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Navigation />
      <div className="min-h-screen bg-transparent flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold flex items-center justify-center gap-2">
              <Users className="h-6 w-6" />
              Join Collaboration Room
            </CardTitle>
            <CardDescription>
              Enter an invite code to join a private room
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="code">Invite Code</Label>
              <Input
                id="code"
                disabled={validating || loading}
                value={inviteCode}
                onChange={(e) => {
                  // Only allow numeric input
                  const numericValue = e.target.value.replace(/\D/g, '');
                  setInviteCode(numericValue);
                  setRoomInfo(null);
                }}
                placeholder="Enter 8-digit code"
                maxLength={8}
                className="text-center text-lg tracking-widest font-mono"
                inputMode="numeric"
                pattern="\d*"
              />
            </div>

            {validating && (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <span className="ml-2 text-muted-foreground">Validating code...</span>
              </div>
            )}

            {roomInfo && (
              <Card className="bg-muted/50">
                <CardContent className="pt-4">
                  <div className="flex items-start gap-3">
                    {roomInfo.is_private ? (
                      <Lock className="h-5 w-5 text-yellow-500 mt-0.5" />
                    ) : (
                      <Users className="h-5 w-5 text-green-500 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <h3 className="font-semibold">{roomInfo.name}</h3>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {roomInfo.description || 'No description'}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2">
                        {roomInfo.participant_count} / {roomInfo.max_participants} participants
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Button 
              onClick={handleJoinRoom} 
              className="w-full" 
              disabled={loading || validating || inviteCode.length !== 8}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Joining...
                </>
              ) : roomInfo ? (
                'Join Room'
              ) : (
                user ? 'Check invitation' : 'Sign in to join'
              )}
            </Button>

            <Button
              variant="ghost"
              onClick={() => navigate('/collaborate')}
              className="w-full"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Rooms
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}