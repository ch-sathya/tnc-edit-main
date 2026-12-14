import React, { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { MessageSquare, Send, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { formatDistanceToNow } from 'date-fns';

interface RoomMessage {
  id: string;
  room_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profile?: {
    user_id: string;
    display_name: string | null;
    username: string | null;
    avatar_url: string | null;
  };
}

const PAGE_SIZE = 100;
function mergeMessages(current: RoomMessage[], incoming: RoomMessage[]) {
  const byId = new Map(current.map(message => [message.id, message]));
  for (const row of incoming) {
    byId.set(row.id, { ...row, profile: row.profile ?? byId.get(row.id)?.profile });
  }
  return [...byId.values()].sort((a, b) =>
    a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

interface RoomChatProps {
  roomId: string;
  isOpen: boolean;
  onClose: () => void;
}

export const RoomChat: React.FC<RoomChatProps> = ({ roomId, isOpen, onClose }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [pages, setPages] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    setMessages([]);
    setPages(1);
    setMore(false);
    setNewMessage('');
    window.addEventListener('online', refresh);
    const channel = supabase
      .channel(`room-chat-${roomId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'room_messages',
          filter: `room_id=eq.${roomId}`,
        },
        async (payload) => {
          if (!active) return;
          const newMsg = payload.new as RoomMessage;
          if (newMsg.room_id !== roomId) return;
          const { data: profile } = await supabase
            .from('profiles')
            .select('user_id, display_name, username, avatar_url')
            .eq('user_id', newMsg.user_id)
            .single();

          if (active) setMessages(prev => mergeMessages(prev, [{ ...newMsg, profile: profile ?? undefined }]));
        }
      )
      .subscribe(state => {
        if (active && state === 'SUBSCRIBED') refresh();
      });

    return () => {
      active = false;
      window.removeEventListener('online', refresh);
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const fetchMessages = async () => {
      setLoading(true);
      setFailed(false);
      try {
        // Rebuild the requested window on reconnect, including any missed inserts.
        // Fetch one extra row to decide whether there is another page.
        const rows: RoomMessage[] = [];
        for (let offset = 0; offset < pages * PAGE_SIZE; offset += PAGE_SIZE) {
          const { data, error } = await supabase.from('room_messages').select('*')
            .eq('room_id', roomId)
            .order('created_at', { ascending: false }).order('id', { ascending: false })
            .range(offset, offset + PAGE_SIZE).abortSignal(signal);
          if (signal.aborted) return;
          if (error) throw error;
          rows.push(...data.slice(0, PAGE_SIZE));
          setMore(data.length > PAGE_SIZE);
          if (data.length <= PAGE_SIZE) break;
        }
        const ids = [...new Set(rows.map(row => row.user_id))];
        if (ids.length) {
          const { data } = await supabase.from('profiles')
            .select('user_id, display_name, username, avatar_url')
            .in('user_id', ids).abortSignal(signal);
          const profiles = new Map(data?.map(profile => [profile.user_id, profile]));
          for (const row of rows) row.profile = profiles.get(row.user_id);
        }
        if (!signal.aborted) setMessages(current => mergeMessages(current, rows));
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    void fetchMessages();
    return () => controller.abort();
  }, [roomId, pages, revision]);

  const latest = messages[messages.length - 1]?.id;
  useEffect(() => {
    const viewport = scrollRef.current?.querySelector('[data-radix-scroll-area-viewport]');
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [latest]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !user || sending) return;

    setSending(true);
    try {
      const { data, error } = await supabase.from('room_messages').insert({
        room_id: roomId,
        user_id: user.id,
        content: newMessage.trim(),
      }).select('*').single();
      if (error || !data || data.room_id !== roomId || data.user_id !== user.id) throw new Error('Message not confirmed');
      setMessages(current => mergeMessages(current, [data]));
      setNewMessage('');
    } catch {
      toast({ title: 'Message not sent', description: 'Your draft is still here. Please try again.', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="h-full flex flex-col bg-[#252526] border-l border-[#3c3c3c]">
      {/* Header */}
      <div className="h-10 flex items-center justify-between px-4 border-b border-[#3c3c3c]">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-gray-400" />
          <span className="text-sm text-gray-300 font-medium">Room Chat</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 max-md:h-10 max-md:w-11 text-gray-400 hover:text-white hover:bg-[#37373d]"
          aria-label="Close chat"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-3" ref={scrollRef}>
        <div className="space-y-3">
          {failed ? (
            <div role="alert" className="text-sm text-gray-200">
              Unable to load room chat.
              <Button variant="ghost" onClick={refresh}>Retry chat</Button>
            </div>
          ) : loading ? (
            <p role="status" className="text-sm text-gray-300">Loading messages…</p>
          ) : more && (
            <Button variant="ghost" size="sm" onClick={() => setPages(value => value + 1)}>
              Load older messages
            </Button>
          )}
          {!loading && !failed && messages.length === 0 ? (
            <p className="text-center text-gray-500 text-sm py-8">
              No messages yet. Start the conversation!
            </p>
          ) : (
            messages.map((message) => {
              const isOwn = message.user_id === user?.id;
              const displayName = isOwn ? 'You' : message.profile?.display_name || message.profile?.username || 'User';
              
              return (
                <div
                  key={message.id}
                  className={`flex gap-2 ${isOwn ? 'flex-row-reverse' : ''}`}
                >
                  <Avatar className="h-7 w-7 shrink-0">
                    <AvatarFallback className="text-xs bg-gradient-to-br from-blue-500 to-purple-600 text-white">
                      {displayName[0].toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className={`flex flex-col ${isOwn ? 'items-end' : ''}`}>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs text-gray-400">{displayName}</span>
                      <span className="text-xs text-gray-600">
                        {formatDistanceToNow(new Date(message.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    <div
                      className={`px-3 py-2 rounded-lg text-sm max-w-[200px] break-words ${
                        isOwn
                          ? 'bg-[#094771] text-white'
                          : 'bg-[#37373d] text-gray-200'
                      }`}
                    >
                      {message.content}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>

      {/* Input */}
      <div className="p-3 border-t border-[#3c3c3c]">
        <div className="flex gap-2">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            aria-label="Room message"
            disabled={sending}
            placeholder="Type a message..."
            className="flex-1 max-md:text-base min-w-0 bg-[#1e1e1e] border-[#3c3c3c] text-gray-200 placeholder:text-gray-500"
          />
          <Button
            size="icon"
            aria-label="Send room message"
            onClick={sendMessage}
            disabled={!newMessage.trim() || sending}
            className="bg-[#094771] hover:bg-[#0a5a8c]"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};
