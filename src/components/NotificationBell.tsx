import { useBadgePreferences } from '@/hooks/useBadgePreferences';
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Bell, Check, Trash2, MessageSquare, Users, FolderOpen, X, UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

import { useQueryClient } from '@tanstack/react-query';
import { notificationKey, useNotifications } from '@/hooks/useNotifications';

interface PendingRequest {
  created_at: string;
  id: string;
  profile: { user_id: string; username: string | null; display_name: string | null; avatar_url: string | null };
}

export const NotificationBell: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const client = useQueryClient();
  const badges = useBadgePreferences(user?.id);
  const { notifications, unreadCount, markAllAsRead, markAsRead,
    deleteNotification, failed, loading, retry } = useNotifications(user?.id);
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
  const [processingRequest, setProcessingRequest] = useState<string | null>(null);

  const owner = user?.id;
  useEffect(() => {
    if (!owner) return;
    const queryKey = notificationKey(owner);
    let active = true;
    let timer: number | undefined;
    const refresh = () => {
      if (!active || document.hidden || timer !== undefined) return;
      timer = window.setTimeout(async () => {
        timer = undefined;
        // A first load can still be in flight when the subscription catches up.
        await client.cancelQueries({ queryKey });
        if (active) void client.invalidateQueries({ queryKey });
      }, 100);
    };
    const filter = { schema: 'public', table: 'notifications', filter: `user_id=eq.${owner}` };
    const channel = supabase.channel(`notifications-${owner}-${crypto.randomUUID()}`)
      .on('postgres_changes', { ...filter, event: 'INSERT' }, refresh)
      .on('postgres_changes', { ...filter, event: 'UPDATE' }, refresh)
      .subscribe(status => {
        if (status === 'SUBSCRIBED') refresh();
      });
    // Reconcile missed events and deletes without subscribing to unfiltered deletes.
    const interval = window.setInterval(() => {
      if (!client.isFetching({ queryKey })) refresh();
    }, 60_000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
      void supabase.removeChannel(channel);
    };
  }, [client, owner]);

  useEffect(() => {
    if (!user) return;

    let active = true;
    const fetchPendingRequests = async () => {
      // Fetch pending connection requests where user is the addressee
      const { data: requests } = await supabase
        .from('user_connections')
        .select('id, requester_id, created_at')
        .eq('addressee_id', user.id)
        .eq('status', 'pending');

      if (requests && requests.length > 0) {
        // Get requester profiles
        const requesterIds = requests.map(r => r.requester_id);
        const { data: profiles } = await supabase
          .from('profiles')
          .select('user_id, username, display_name, avatar_url')
          .in('user_id', requesterIds);

        const requestsWithProfiles = requests.map(req => ({
          ...req,
          profile: profiles?.find(p => p.user_id === req.requester_id) || {
            user_id: req.requester_id,
            username: null,
            display_name: 'Unknown User',
            avatar_url: null
          }
        }));

        if (active) setPendingRequests(requestsWithProfiles);
      } else {
        if (active) setPendingRequests([]);
      }
    };

    fetchPendingRequests();

    // Subscribe to connection requests
    const connChannel = supabase
      .channel('connection_requests')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'user_connections',
          filter: `addressee_id=eq.${user.id}`,
        },
        () => {
          fetchPendingRequests();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'user_connections',
        },
        () => {
          fetchPendingRequests();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_connections',
        },
        () => {
          fetchPendingRequests();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(connChannel);
    };
  }, [user]);

  const handleConnectionAction = async (requestId: string, action: 'accept' | 'decline') => {
    if (!user) return;
    try {
      setProcessingRequest(requestId);
      
      if (action === 'accept') {
        const { error } = await supabase
          .from('user_connections')
          .update({ status: 'accepted', updated_at: new Date().toISOString() })
          .eq('id', requestId)
          .eq('addressee_id', user.id)
          .eq('status', 'pending')
          .select('id').single();

        if (error) throw error;

        toast({
          title: "Accepted",
          description: "Connection request accepted"
        });
      } else {
        const { error } = await supabase
          .from('user_connections')
          .delete()
          .eq('id', requestId)
          .eq('addressee_id', user.id)
          .eq('status', 'pending')
          .select('id').single();

        if (error) throw error;

        toast({
          title: "Declined",
          description: "Connection request declined"
        });
      }

      setPendingRequests(prev => prev.filter(r => r.id !== requestId));
    } catch {
      toast({
        title: "Error",
        description: "Failed to process request",
        variant: "destructive"
      });
    } finally {
      setProcessingRequest(null);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'message':
        return <MessageSquare className="h-4 w-4" />;
      case 'room_invite':
        return <Users className="h-4 w-4" />;
      case 'project':
        return <FolderOpen className="h-4 w-4" />;
      case 'connection_request':
        return <UserPlus className="h-4 w-4" />;
      default:
        return <Bell className="h-4 w-4" />;
    }
  };

  const totalUnread = pendingRequests.length + notifications.filter(
    item => !item.read && badges.enabled(item.type)
  ).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label="Notifications" variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {totalUnread > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center">
              {totalUnread > 9 ? '9+' : totalUnread}
            </span>
          )}
          <span className="sr-only">Notifications</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-3 py-2 border-b">
          <span className="font-semibold">Notifications</span>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllAsRead}>
              Mark all read
            </Button>
          )}
        </div>
        <ScrollArea className="h-[350px]">
          {/* Pending Connection Requests */}
          {pendingRequests.length > 0 && (
            <>
              <div className="px-3 py-2 text-xs font-medium text-muted-foreground bg-muted/50">
                Connection Requests
              </div>
              {pendingRequests.map((request) => (
                <div
                  key={request.id}
                  className="flex flex-col gap-2 p-3 border-b bg-secondary/30"
                >
                  <div className="flex items-center gap-3">
                    <div className="mt-0.5 text-primary">
                      <UserPlus className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">
                        {request.profile.display_name || request.profile.username || 'Someone'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        wants to connect
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDistanceToNow(new Date(request.created_at), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2 ml-7">
                    <Button
                      size="sm"
                      className="flex-1 h-7"
                      aria-label="Accept request"
                      onClick={() => handleConnectionAction(request.id, 'accept')}
                      disabled={processingRequest === request.id}
                    >
                      <Check className="h-3 w-3 mr-1" />
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 h-7"
                      aria-label="Decline request"
                      onClick={() => handleConnectionAction(request.id, 'decline')}
                      disabled={processingRequest === request.id}
                    >
                      <X className="h-3 w-3 mr-1" />
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </>
          )}

          {/* Regular Notifications */}
          {failed ? (
            <div role="alert" className="p-4">
              Could not load notifications.
              <Button variant="ghost" onClick={retry}>Try again</Button>
            </div>
          ) : loading ? (
            <div role="status" className="p-4">Loading notifications…</div>
          ) : notifications.length === 0 && pendingRequests.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              No notifications yet
            </div>
          ) : notifications.length > 0 ? (
            <>
              {pendingRequests.length > 0 && (
                <div className="px-3 py-2 text-xs font-medium text-muted-foreground bg-muted/50">
                  Other Notifications
                </div>
              )}
              {notifications.map((notification) => (
                <DropdownMenuItem
                  key={notification.id}
                  className={`flex items-start gap-3 p-3 cursor-pointer ${
                    !notification.read ? 'bg-secondary/50' : ''
                  }`}
                  onClick={() => !notification.read && markAsRead(notification.id)}
                >
                  <div className="mt-0.5 text-muted-foreground">
                    {getIcon(notification.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">
                      {notification.title}
                    </p>
                    {notification.message && (
                      <p className="text-xs text-muted-foreground truncate">
                        {notification.message}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      {formatDistanceToNow(new Date(notification.created_at), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete notification"
                    className="h-6 w-6 shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNotification(notification.id);
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </DropdownMenuItem>
              ))}
            </>
          ) : null}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
