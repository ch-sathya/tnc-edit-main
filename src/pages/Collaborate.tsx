import { useRoomInvite } from '@/hooks/useRoomInvite';
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Navigation from '@/components/Navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Users, Lock, Globe, Plus, Search, MoreVertical, Trash2, Code, Share2, Copy, Check, KeyRound, GitBranch } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface CollaborationRoom {
  id: string;
  name: string;
  description: string;
  is_private: boolean;
  max_participants: number;
  created_by: string;
  created_at: string;
  creator_name?: string;
  participant_count?: number;
  is_member?: boolean;
}

const Collaborate = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const entry = useLocation();
  const [rooms, setRooms] = useState<CollaborationRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(entry.state?.compose === true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [roomToDelete, setRoomToDelete] = useState<CollaborationRoom | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [shareRoom, setShareRoom] = useState<CollaborationRoom | null>(null);
  const { prepareInvite, inviteCode, generatingCode, copiedCode, copyInviteCode, expires } = useRoomInvite(user?.id);
  const [joinCodeDialogOpen, setJoinCodeDialogOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [newRoom, setNewRoom] = useState({
    name: '',
    description: '',
    is_private: false,
    max_participants: 10
  });

  const fetchRooms = useCallback(async () => {
    try {
      setLoading(true);
      
      // Fetch rooms without the broken foreign key join
      const { data, error } = await supabase
        .from('collaboration_rooms')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Get participant counts and creator names for each room
      const roomsWithDetails = await Promise.all(
        (data || []).map(async (room) => {
          // Get participant count
          const { data: roster, count } = await supabase
            .from('room_participants')
            .select('user_id', { count: 'exact' })
            .eq('room_id', room.id);
          
          // Get creator profile
          const { data: creatorProfile } = await supabase
            .from('profiles')
            .select('display_name, username')
            .eq('user_id', room.created_by)
            .maybeSingle();
          
          return {
            ...room,
            participant_count: count || 0,
            is_member: roster?.some(member => member.user_id === user?.id),
            creator_name: creatorProfile?.display_name || creatorProfile?.username || 'Unknown'
          };
        })
      );

      setRooms(roomsWithDetails as CollaborationRoom[]);
    } catch (error) {
      console.error('Error fetching rooms:', error);
      toast({
        title: "Error",
        description: "Failed to load collaboration rooms",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  }, [user?.id, toast]);

  useEffect(() => {
    if (user) void fetchRooms();
    else setLoading(false);
  }, [user, fetchRooms]);

  const createRoom = async () => {
    if (!newRoom.name.trim()) {
      toast({
        title: "Error",
        description: "Please enter a room name",
        variant: "destructive"
      });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('collaboration_rooms')
        .insert([
          {
            name: newRoom.name,
            description: newRoom.description,
            is_private: newRoom.is_private,
            max_participants: newRoom.max_participants,
            created_by: user?.id
          }
        ])
        .select()
        .single();

      if (error) throw error;

      // Add creator as participant
      await supabase
        .from('room_participants')
        .insert([
          {
            room_id: data.id,
            user_id: user?.id,
            role: 'owner'
          }
        ]);

      toast({
        title: "Success",
        description: "Collaboration room created successfully"
      });

      setIsCreateModalOpen(false);
      setNewRoom({
        name: '',
        description: '',
        is_private: false,
        max_participants: 10
      });

      // Navigate to the new room
      navigate(`/collaborate/${data.id}`);
    } catch (error) {
      console.error('Error creating room:', error);
      toast({
        title: "Error",
        description: "Failed to create collaboration room",
        variant: "destructive"
      });
    }
  };

  const deleteRoom = async () => {
    if (!roomToDelete) return;

    try {
      // First delete participants
      await supabase
        .from('room_participants')
        .delete()
        .eq('room_id', roomToDelete.id);

      // Then delete the room code
      await supabase
        .from('collaboration_code')
        .delete()
        .eq('room_id', roomToDelete.id);

      // Finally delete the room
      const { error } = await supabase
        .from('collaboration_rooms')
        .delete()
        .eq('id', roomToDelete.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Room deleted successfully"
      });

      setDeleteDialogOpen(false);
      setRoomToDelete(null);
      fetchRooms();
    } catch (error) {
      console.error('Error deleting room:', error);
      toast({
        title: "Error",
        description: "Failed to delete room",
        variant: "destructive"
      });
    }
  };

  const generateInviteCode = async (room: CollaborationRoom) => {
    if (!await prepareInvite(room.id, isRoomOwner(room))) return;
    setShareRoom(room);
    setShareDialogOpen(true);
  };

  const handleJoinByCode = () => {
    if (joinCode.length === 8) {
      navigate(`/collaborate/join?code=${joinCode.trim()}`);
    }
  };

  const filteredRooms = rooms.filter(room =>
    room.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    room.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isRoomOwner = (room: CollaborationRoom) => room.created_by === user?.id;

  return (
    <>
      <Navigation />
      <div className="min-h-screen bg-transparent">
        <div className="container mx-auto py-8 px-4 max-w-7xl">
          {/* Header */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
            <div>
              <h1 className="text-4xl font-bold text-foreground mb-2">Collaborative Workspaces</h1>
              <p className="text-muted-foreground">
                Create a workspace, invite your team, and work together in realtime
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="lg" onClick={() => setJoinCodeDialogOpen(true)}>
                <KeyRound className="h-4 w-4 mr-2" />
                Join by Code
              </Button>
              <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
                <DialogTrigger asChild>
                  <Button size="lg">
                    <Plus className="h-4 w-4 mr-2" />
                    New Workspace
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create a Collaborative Workspace</DialogTitle>
                  <DialogDescription>
                    Start a blank workspace. Invite collaborators after creating the room.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="name">Workspace Name</Label>
                    <Input
                      id="name"
                      placeholder="My Awesome Project"
                      value={newRoom.name}
                      onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                    />
                  </div>
                  <div className="rounded-md border border-border bg-secondary/30 p-4">
                    <div className="flex items-start gap-3">
                      <GitBranch className="h-5 w-5 text-ember mt-0.5" />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium">Import from a repository</p>
                          <Badge variant="outline" className="text-[10px] uppercase tracking-wide">Coming soon</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">Repository import and push-back aren't available yet. Files you create here stay in this workspace — nothing is pushed to an external repository.</p>
                        <Button type="button" variant="outline" size="sm" className="mt-3" disabled>Connect Git provider</Button>
                      </div>
                    </div>

                  </div>
                  <div>
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      placeholder="What are you working on?"
                      value={newRoom.description}
                      onChange={(e) => setNewRoom({ ...newRoom, description: e.target.value })}
                      rows={3}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="private">Private Room</Label>
                    <Switch
                      id="private"
                      checked={newRoom.is_private}
                      onCheckedChange={(checked) => setNewRoom({ ...newRoom, is_private: checked })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="max">Max Participants</Label>
                    <Input
                      id="max"
                      type="number"
                      min="2"
                      max="50"
                      value={newRoom.max_participants}
                      onChange={(e) => setNewRoom({ ...newRoom, max_participants: parseInt(e.target.value) })}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCreateModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={createRoom}>Create Blank Workspace</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

          {/* Search */}
          <Card className="mb-8">
            <CardContent className="pt-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search collaboration rooms..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </CardContent>
          </Card>

          {/* Rooms Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map(i => (
                <Card key={i}>
                  <CardHeader>
                    <Skeleton className="h-6 w-3/4 mb-2" />
                    <Skeleton className="h-4 w-full" />
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filteredRooms.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Users className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">No rooms found</h3>
                <p className="text-muted-foreground mb-4">
                  {searchQuery ? 'Try adjusting your search' : 'Create your first collaboration room to get started!'}
                </p>
                {!searchQuery && (
                  <Button onClick={() => setIsCreateModalOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Create Room
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredRooms.map((room) => (
                <Card key={room.id} className="hover:shadow-lg transition-shadow group">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="line-clamp-1 flex items-center gap-2">
                        {room.is_private ? (
                          <Lock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                        ) : (
                          <Globe className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                        )}
                        {room.name}
                      </CardTitle>
                      {isRoomOwner(room) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              aria-label="Room actions" className="h-8 w-8"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem disabled={generatingCode} onClick={() => generateInviteCode(room)}>
                              <Share2 className="h-4 w-4 mr-2" />Share room
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              className="text-destructive focus:text-destructive"
                              onClick={() => {
                                setRoomToDelete(room);
                                setDeleteDialogOpen(true);
                              }}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete Room
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                    <CardDescription className="line-clamp-2">
                      {room.description || 'No description provided'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Created by</span>
                        <span className="font-medium">
                          {room.creator_name || 'Unknown'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Participants</span>
                        <Badge variant="secondary">
                          {room.participant_count || 0} / {room.max_participants}
                        </Badge>
                      </div>
                      <Button 
                        className="w-full" 
                        onClick={() => navigate(`/collaborate/${room.id}`)}
                        disabled={room.max_participants != null && room.participant_count >= room.max_participants && !room.is_member && !isRoomOwner(room)}
                      >
                        {room.max_participants != null && room.participant_count >= room.max_participants && !room.is_member && !isRoomOwner(room) ? (
                          'Room Full'
                        ) : (
                          <>
                            <Code className="h-4 w-4 mr-2" />
                            Enter Room
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Collaboration Room</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{roomToDelete?.name}"? This will permanently remove the room and all its content. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={deleteRoom}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Room
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Share Invite Dialog */}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share Room</DialogTitle>
            <DialogDescription>
              Share this invite code to let others join "{shareRoom?.name}"
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Input 
                aria-label="Invitation code" value={inviteCode}
                readOnly 
                className="font-mono text-lg tracking-widest text-center"
              />
              <Button aria-label="Copy invitation link" disabled={!inviteCode} onClick={copyInviteCode} variant="outline">
                {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground text-center">
              {inviteCode ? <>{window.location.origin}/collaborate/join?code={inviteCode}
                {expires && <span className="block">Expires {new Date(expires).toLocaleString()}</span>}
              </> : 'Invitation expired. Reopen Share room for a new code.'}
            </p>
          </div>
          <DialogFooter>
            <Button onClick={() => setShareDialogOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Join by Code Dialog */}
      <Dialog open={joinCodeDialogOpen} onOpenChange={setJoinCodeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Join by Invite Code</DialogTitle>
            <DialogDescription>
              Enter the 8-digit invite code to join a room
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input 
              value={joinCode}
              onChange={(e) => {
                const numericValue = e.target.value.replace(/\D/g, '');
                setJoinCode(numericValue);
              }}
              placeholder="Enter 8-digit code"
              maxLength={8}
              className="font-mono text-lg tracking-widest text-center"
              inputMode="numeric"
              pattern="\d*"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setJoinCodeDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleJoinByCode} disabled={joinCode.length !== 8 || !/^\d{8}$/.test(joinCode)}>
              Join Room
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default Collaborate;
