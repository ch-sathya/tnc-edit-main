import {useRoomEditor} from '@/hooks/useRoomEditor';
import {EditorPreferences} from '@/components/collaboration/EditorPreferences';
import {RoomProblems} from '@/components/collaboration/RoomProblems';
import {useReducedMotion} from 'framer-motion';
import PageLoader from '@/components/PageLoader';
import WorkspaceSearch, {type SearchMode} from '@/components/collaboration/WorkspaceSearch';
import { rememberWorkspace } from '@/hooks/useReading';
import { bindMonacoRuntime } from '@/lib/monacoRuntime';
import { useIsMobile } from '@/hooks/use-mobile';
import { useEditGuard } from '@/hooks/useEditGuard';
import type { Tables } from '@/integrations/supabase/types';
import { summarizePresence } from '@/lib/roomPresence';
import { useRoomInvite } from '@/hooks/useRoomInvite';
import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useYjsCollaboration } from '@/hooks/useYjsCollaboration';
import { executeCode } from '@/lib/codeExecution';
import { RoomChat } from '@/components/RoomChat';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import Editor, { OnMount } from '@/lib/localEditor';
import type * as Monaco from 'monaco-editor';
import {
  FolderOpen, FileCode, FilePlus, ChevronRight, ChevronDown,
  X, Save, Play, Settings, Users, ArrowLeft, MoreVertical,
  Trash2, Search, Terminal, Circle, FileJson, FileText,
  File as FileIcon, MessageSquare, UserCog, Copy, Check,
  Share2, Loader2, PanelLeftClose, PanelLeft, Download,
  RefreshCw, Wifi, WifiOff, Eye, Clock
} from 'lucide-react';

// ─── Types ─────────────────────────────────────────────
interface RoomFile {
  id: string;
  name: string;
  path: string;
  content: string;
  language: string;
  isFolder?: boolean;
  children?: RoomFile[];
  isOpen?: boolean;
  isDirty?: boolean;
}

interface Participant {
  id: string;
  user_id: string;
  role: string;
  profile?: {
    username: string;
    display_name: string;
    avatar_url: string;
  };
}

interface Room {
  id: string;
  name: string;
  description: string;
  is_private: boolean;
  created_by: string;
  max_participants: number;
}

// ─── Constants ─────────────────────────────────────────
const languageMap: Record<string, string> = {
  js: 'javascript', jsx: 'jsx', ts: 'typescript', tsx: 'tsx',
  py: 'python', html: 'html', css: 'css', scss: 'scss', json: 'json',
  md: 'markdown', sql: 'sql', yaml: 'yaml', yml: 'yaml', xml: 'xml',
  go: 'go', rs: 'rust', java: 'java', cpp: 'cpp', c: 'c',
  sh: 'shell', bash: 'shell', rb: 'ruby', php: 'php',
};

const IDLE_TIMEOUT = 3 * 60 * 1000;   // 3 min → away
const AWAY_TIMEOUT = 10 * 60 * 1000;  // 10 min → offline

const getFileIcon = (fileName: string, isFolder: boolean) => {
  if (isFolder) return <FolderOpen className="h-4 w-4 text-yellow-500" />;
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const iconMap: Record<string, React.ReactNode> = {
    js: <FileCode className="h-4 w-4 text-yellow-400" />,
    jsx: <FileCode className="h-4 w-4 text-yellow-400" />,
    ts: <FileCode className="h-4 w-4 text-blue-400" />,
    tsx: <FileCode className="h-4 w-4 text-blue-400" />,
    json: <FileJson className="h-4 w-4 text-yellow-300" />,
    md: <FileText className="h-4 w-4 text-gray-400" />,
    txt: <FileText className="h-4 w-4 text-gray-400" />,
    html: <FileCode className="h-4 w-4 text-orange-400" />,
    css: <FileCode className="h-4 w-4 text-blue-300" />,
    scss: <FileCode className="h-4 w-4 text-pink-400" />,
    py: <FileCode className="h-4 w-4 text-green-400" />,
    go: <FileCode className="h-4 w-4 text-cyan-400" />,
    rs: <FileCode className="h-4 w-4 text-orange-500" />,
    java: <FileCode className="h-4 w-4 text-red-400" />,
  };
  return iconMap[ext] || <FileIcon className="h-4 w-4 text-gray-400" />;
};

const getLanguageFromFileName = (fileName: string): string => {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  return languageMap[ext] || 'plaintext';
};

// ─── Presence Status Colors ───────────────────────────
const statusColors: Record<string, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-500',
  offline: 'bg-gray-500',
};

const statusLabels: Record<string, string> = {
  online: 'Online',
  away: 'Away',
  offline: 'Offline',
};

// ─── Main Component ───────────────────────────────────
const CollaborationRoom = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  // Room & data state
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [files, setFiles] = useState<RoomFile[]>([]);
  const [openFiles, setOpenFiles] = useState<RoomFile[]>([]);
  const [activeFile, setActiveFile] = useState<RoomFile | null>(null);
  const access = useRef<AbortController | null>(null);
  const [isParticipant, setIsParticipant] = useState(false);
  const [roomFailure, setRoomFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // UI state
  const [showNewFileDialog, setShowNewFileDialog] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const mobile = useIsMobile();
  const [desktopSidebar, setDesktopSidebar] = useState(true);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState<string[]>([]);
  const [stdinInput, setStdinInput] = useState('');
  const [showStdinPanel, setShowStdinPanel] = useState(false);
  const reducedMotion=useReducedMotion();
  const preferences=useRoomEditor();
  const {settings}=preferences;
  const [preferencesOpen,setPreferencesOpen]=useState(false);
  const [problemsOpen,setProblemsOpen]=useState(false);
  const [diagnostics,setDiagnostics]=useState<{fileId:string;markers:Monaco.editor.IMarker[]}|null>(null);
  const problems=diagnostics&&diagnostics.fileId===activeFile?.id?diagnostics.markers:[];
  const [searchMode,setSearchMode]=useState<SearchMode|null>(null);
  const jump=useRef<{id:string;line:number;column:number}|null>(null);
  const reveal=useCallback((editor:Monaco.editor.IStandaloneCodeEditor,id:string)=>{
    const target=jump.current;
    if(target?.id!==id)return;
    jump.current=null;
    editor.setPosition({lineNumber:target.line,column:target.column});
    editor.revealLineInCenter(target.line);
    editor.focus();
  },[]);
  const [isSaving, setIsSaving] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const showSidebar = mobile ? mobileSidebar && !showChat : desktopSidebar;
  const toggleSidebar = useCallback(() => {
    if (mobile) {
      setShowChat(false);
      setMobileSidebar(!showSidebar);
    } else {
      setDesktopSidebar(value => !value);
    }
  }, [mobile, showSidebar]);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [showParticipantsPanel, setShowParticipantsPanel] = useState(false);
  const { prepareInvite, inviteCode, generatingCode, copiedCode, copyInviteCode, expires } = useRoomInvite(user?.id);
  const [copiedRoomId, setCopiedRoomId] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [editorCursorInfo, setEditorCursorInfo] = useState({ line: 1, col: 1 });

  // Presence state
  const [presence, setPresence] = useState<Parameters<typeof summarizePresence>[0]>([]);
  const switching = useRef(false);
  const currentFileName = useRef<string | null>(null);
  useEffect(() => { currentFileName.current = activeFile?.name ?? null; }, [activeFile?.name]);

  // Refs
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const [editorInstance, setEditorInstance] = useState<{ fileId: string; editor: Monaco.editor.IStandaloneCodeEditor } | null>(null);
  const presenceChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const idleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const awayTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const userName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Anonymous';

  // Conflict-free collaborative editing + live cursors for the active file
  const { status: syncStatus, peers: collaborators, save: saveSnapshot, hasUnsyncedChanges } = useYjsCollaboration({
    accessSignal: access.current?.signal,
    roomId: isParticipant ? roomId : undefined,
    fileId: activeFile?.id,
    initialContent: activeFile?.content ?? '',
    editor: editorInstance && editorInstance.fileId === activeFile?.id ? editorInstance.editor : null,
    userId: user?.id,
    userName,
  });

  useEditGuard(Boolean(user && isParticipant && hasUnsyncedChanges));
  const activeFileIdRef = useRef<string | undefined>(undefined);
  useEffect(() => { activeFileIdRef.current = activeFile?.id; }, [activeFile?.id]);

  // ─── Presence Management ────────────────────────────
  const broadcastPresenceStatus = useCallback(async (status: string) => {
    if (!presenceChannelRef.current || !user) return;
    await presenceChannelRef.current.track({
      user_id: user.id,
      user_name: userName,
      online_at: new Date().toISOString(),
      status,
      lastActivity: Date.now(),
      isTyping: false,
      currentFile: currentFileName.current,
    });
  }, [user, userName]);

  const resetIdleTimers = useCallback(() => {
    lastActivityRef.current = Date.now();

    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (awayTimerRef.current) clearTimeout(awayTimerRef.current);

    // Broadcast online status
    broadcastPresenceStatus('online');

    // Set idle → away after IDLE_TIMEOUT
    idleTimerRef.current = setTimeout(() => {
      broadcastPresenceStatus('away');

      // Set away → offline after AWAY_TIMEOUT
      awayTimerRef.current = setTimeout(() => {
        broadcastPresenceStatus('offline');
      }, AWAY_TIMEOUT - IDLE_TIMEOUT);
    }, IDLE_TIMEOUT);
  }, [broadcastPresenceStatus]);

  // Activity tracking listeners
  useEffect(() => {
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivityRef.current > 1000) {
        resetIdleTimers();
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(e => document.addEventListener(e, handleActivity, { passive: true }));
    const handleVisibility = () => {
      if (document.hidden) {
        broadcastPresenceStatus('away');
      } else {
        resetIdleTimers();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      events.forEach(e => document.removeEventListener(e, handleActivity));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (awayTimerRef.current) clearTimeout(awayTimerRef.current);
    };
  }, [resetIdleTimers, broadcastPresenceStatus]);

  // ─── Editor Mount ───────────────────────────────────
  // Remote cursors/selections are rendered by the Yjs Monaco binding (awareness).
  const selectedFileId = activeFile?.id;
  const handleEditorMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    bindMonacoRuntime(monaco);
    const updateMarkers=()=>{
      const resource=editor.getModel()?.uri;
      if(!resource||!selectedFileId)return;
      const markers=monaco.editor.getModelMarkers({resource}).filter(m=>m.severity===monaco.MarkerSeverity.Error||m.severity===monaco.MarkerSeverity.Warning);
      setDiagnostics({fileId:selectedFileId,markers});
    };
    updateMarkers();
    const subscription=monaco.editor.onDidChangeMarkers(uris=>{
      if(uris.some(uri=>uri.toString()===editor.getModel()?.uri.toString()))updateMarkers();
    });
    editor.onDidDispose(()=>subscription.dispose());
    monacoRef.current = monaco;
    if (selectedFileId) setEditorInstance({ fileId: selectedFileId, editor });

    editor.onDidChangeCursorPosition((e) => {
      setEditorCursorInfo({ line: e.position.lineNumber, col: e.position.column });
    });
  }, [selectedFileId]);

  useEffect(()=>{
    if(editorInstance?.fileId===selectedFileId){
      editorInstance?.editor.getModel()?.updateOptions({tabSize:settings.indent,insertSpaces:true});
    }
  },[editorInstance,selectedFileId,settings.indent]);
  const memberId = user?.id;

  // ─── Fetch Room ─────────────────────────────────────
  useEffect(() => {
    if (!roomId || !memberId) return;

    let active = true;
    const fetchRoom = async () => {
      try {
        setLoading(true);
        setRoomFailure(null);

        const { data: roomData, error: roomError } = await supabase
          .from('collaboration_rooms')
          .select('*')
          .eq('id', roomId)
          .single();

        if (!active) return;
        if (roomError?.code === 'PGRST116') return;
        if (roomError || !roomData) throw new Error('Room unavailable');

        const membership = await supabase.from('room_participants')
          .select('id').eq('room_id', roomId).eq('user_id', memberId).maybeSingle();
        if (!active) return;
        if (membership.error) throw new Error('Membership unavailable');
        if (!membership.data) {
          if (roomData.is_private !== false && roomData.created_by !== memberId) {
            setRoomFailure('Join this private room with an invitation.');
            return;
          }
          const joined = await supabase.from('room_participants')
            .insert({ room_id: roomId, user_id: memberId,
              role: roomData.created_by === memberId ? 'owner' : 'member' })
            .select('id').single();
          if (!active) return;
          if (joined.error || !joined.data) throw new Error('Membership unavailable');
        }

        // Fetch participants
        const { data: participantsData } = await supabase
          .from('room_participants')
          .select('*')
          .eq('room_id', roomId);

        if (participantsData) {
          const userIds = participantsData.map(p => p.user_id);
          const { data: profiles } = await supabase
            .from('profiles')
            .select('user_id, username, display_name, avatar_url')
            .in('user_id', userIds);

          setParticipants(
            participantsData.map(p => ({
              ...p,
              profile: profiles?.find(prof => prof.user_id === p.user_id),
            })) as Participant[]
          );
        }

        // Fetch files
        if (!active) return;
        const { data: filesData, error: fileError } = await supabase
          .from('collaboration_files')
          .select('*')
          .eq('room_id', roomId)
          .order('created_at', { ascending: true });

        if (!active) return;
        if (fileError || !filesData) throw new Error('Files unavailable');
        if (filesData.length > 0) {
          const roomFiles: RoomFile[] = filesData.map((file) => ({
            id: file.id, name: file.name, path: file.path,
            content: file.content || '',
            language: file.language || getLanguageFromFileName(file.name),
          }));
          setFiles(roomFiles);
          // Auto-open first file
          setOpenFiles([roomFiles[0]]);
          setActiveFile(roomFiles[0]);
        } else {
          // Create default file
          const defaultContent = '// Welcome to the collaboration room!\n// Start coding together!\n\nconsole.log("Hello, World!");\n';
          const { data: newFile } = await supabase
            .from('collaboration_files')
            .insert([{
              room_id: roomId,
              name: 'index.js', path: '/index.js',
              content: defaultContent, language: 'javascript',
              created_by: memberId,
            }])
            .select()
            .single();

          if (!active) return;
          if (!newFile) throw new Error('File creation failed');
          const f: RoomFile = {
            id: newFile.id, name: newFile.name, path: newFile.path,
            content: newFile.content || '', language: newFile.language || 'javascript',
          };
          setFiles([f]);
          setOpenFiles([f]);
          setActiveFile(f);
        }
        access.current = new AbortController();
        setRoom(roomData);
        if (memberId) rememberWorkspace(memberId, '/collaborate/' + roomData.id);
        setIsParticipant(true);
      } catch {
        if (active) setRoomFailure('Could not open this room. Check your access and try again.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchRoom();
    return () => { active = false; };
  }, [roomId, memberId, attempt]);

  // ─── Real-time Subscriptions ────────────────────────
  useEffect(() => {
    if (!roomId || !user || !isParticipant) return;

    let active = true;
    // Presence channel
    const presenceChannel = supabase.channel(`room-presence-${roomId}`);
    presenceChannelRef.current = presenceChannel;

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        if (active) setPresence(Object.values(presenceChannel.presenceState<{
          user_id: string; status: string; isTyping?: boolean;
        }>()).flat());
      })
      .subscribe(async (status) => {
        if (!active) return;
        if (status !== 'SUBSCRIBED') {
          setPresence([]);
          return;
        }
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({
            user_id: user.id,
            user_name: userName,
            online_at: new Date().toISOString(),
            status: 'online',
            lastActivity: Date.now(),
            isTyping: false,
            currentFile: null,
          });
          if (active) resetIdleTimers();
        }
      });

    // File changes channel
    const filesChannel = supabase
      .channel(`room-files-${roomId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'collaboration_files',
        filter: `room_id=eq.${roomId}`,
      }, (payload) => {
        if (payload.eventType === 'INSERT') {
          const f = payload.new as Tables<'collaboration_files'>;
          setFiles(prev => prev.some(x => x.id === f.id) ? prev : [...prev, {
            id: f.id, name: f.name, path: f.path,
            content: f.content || '', language: f.language || 'plaintext',
          }]);
        } else if (payload.eventType === 'UPDATE') {
          const f = payload.new as Tables<'collaboration_files'>;
          // The open file's text is owned by the CRDT session — never overwrite it here.
          const isOpenInEditor = activeFileIdRef.current === f.id;
          const update = (file: RoomFile) =>
            file.id === f.id
              ? {
                  ...file,
                  content: isOpenInEditor ? file.content : (f.content || ''),
                  language: f.language || file.language,
                }
              : file;
          setFiles(prev => prev.map(update));
          setOpenFiles(prev => prev.map(update));
        } else if (payload.eventType === 'DELETE') {
          const id = (payload.old as { id: string }).id;
          setFiles(prev => prev.filter(f => f.id !== id));
          setOpenFiles(prev => prev.filter(f => f.id !== id));
          setActiveFile(prev => prev?.id === id ? null : prev);
        }
      })
      .subscribe();

    // A removal event may be missed while a tab is offline or hidden.
    const controller = access.current;
    let generation = 0;
    const revoke = () => {
      if (!active) return;
      controller?.abort();
      setIsParticipant(false);
      setRoom(null);
      setActiveFile(null);
      setEditorInstance(null);
      setFiles([]);
      setOpenFiles([]);
      setParticipants([]);
      setRoomFailure('Your room membership has ended.');
    };
    const refreshMembers = async (full = false) => {
      const current = ++generation;
      const valid = () => active && !controller?.signal.aborted && current === generation;
      const query = supabase.from('room_participants').select('*').eq('room_id', roomId);
      if (!full) query.eq('user_id', user.id);
      const { data, error } = await query;
      if (!valid()) return;
      if (error) {
        if (error.code === '42501') revoke();
        return;
      }
      if (!data?.some(member => member.user_id === user.id)) {
        revoke();
        return;
      }
      if (!full) return;
      const { data: profiles } = await supabase.from('profiles')
        .select('user_id, username, display_name, avatar_url')
        .in('user_id', data.map(member => member.user_id));
      if (valid()) setParticipants(data.map(member => ({
        ...member, profile: profiles?.find(profile => profile.user_id === member.user_id),
      })) as Participant[]);
    };
    const checkAccess = () => { void refreshMembers(); };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (session && session.user.id !== user.id)) revoke();
    });
    window.addEventListener('online', checkAccess);
    window.addEventListener('focus', checkAccess);
    const timer = window.setInterval(checkAccess, 30000);
    const participantsChannel = supabase
      .channel(`room-participants-${roomId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'room_participants',
        filter: `room_id=eq.${roomId}`,
      }, () => { void refreshMembers(true); })
      .subscribe(state => {
        if (state === 'SUBSCRIBED') void refreshMembers(true);
      });

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('online', checkAccess);
      window.removeEventListener('focus', checkAccess);
      subscription.unsubscribe();
      presenceChannelRef.current = null;
      setPresence([]);
      supabase.removeChannel(presenceChannel);
      supabase.removeChannel(filesChannel);
      supabase.removeChannel(participantsChannel);
    };
  }, [roomId, user, userName, resetIdleTimers, isParticipant]);

  // ─── Typing broadcast ──────────────────────────────
  const broadcastTyping = useCallback(async (isTyping: boolean) => {
    if (!presenceChannelRef.current || !user) return;
    await presenceChannelRef.current.track({
      user_id: user.id,
      user_name: userName,
      online_at: new Date().toISOString(),
      status: 'online',
      lastActivity: Date.now(),
      isTyping,
      currentFile: currentFileName.current,
    });
  }, [user, userName]);

  // ─── Actions ────────────────────────────────────────
  const canLeaveFile = useCallback(async () => {
    if (switching.current || access.current?.signal.aborted) return false;
    if (!hasUnsyncedChanges) return true;
    switching.current = true;
    try {
      if (syncStatus !== 'offline' && await saveSnapshot()) return true;
      toast({ title: 'Your edits are still open. Save or copy them before leaving.' });
      return false;
    } finally {
      switching.current = false;
    }
  }, [hasUnsyncedChanges, syncStatus, toast, saveSnapshot]);

  useEffect(()=>{
    if(editorInstance && editorInstance.fileId===activeFile?.id && !searchMode) reveal(editorInstance.editor,editorInstance.fileId);
  },[editorInstance,activeFile?.id,searchMode,reveal]);

  const handleFileSelect = useCallback(async (file: RoomFile) => {
    if (file.isFolder) {
      setFiles(prev => prev.map(f => f.id === file.id ? { ...f, isOpen: !f.isOpen } : f));
      return;
    }
    if (activeFile?.id !== file.id && !await canLeaveFile()) return;
    setMobileSidebar(false);
    if (activeFile?.id === file.id) return;
    if (!openFiles.some(f => f.id === file.id)) {
      setOpenFiles(prev => [...prev, file]);
    }
    setActiveFile(file);
  }, [openFiles, activeFile?.id, canLeaveFile]);

  const handleFileClose = useCallback(async (fileId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (activeFile?.id === fileId && !await canLeaveFile()) return;
    setOpenFiles(prev => prev.filter(f => f.id !== fileId));
    if (activeFile?.id === fileId) {
      const remaining = openFiles.filter(f => f.id !== fileId);
      setActiveFile(remaining.length > 0 ? remaining[remaining.length - 1] : null);
    }
  }, [activeFile, openFiles, canLeaveFile]);

  // Monaco changes are produced by the CRDT binding; persistence is handled by
  // useYjsCollaboration. Here we only mirror text locally and signal typing.
  const handleCodeChange = useCallback((value: string | undefined) => {
    if (!activeFile || value === undefined) return;

    const updateFn = (f: RoomFile) =>
      f.id === activeFile.id ? { ...f, content: value, isDirty: true } : f;
    setFiles(prev => prev.map(updateFn));
    setOpenFiles(prev => prev.map(updateFn));
    setActiveFile(prev => prev ? { ...prev, content: value, isDirty: true } : null);

    broadcastTyping(true);
    resetIdleTimers();

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => broadcastTyping(false), 1200);
  }, [activeFile, broadcastTyping, resetIdleTimers]);

  const handleSaveFile = useCallback(async () => {
    if (!activeFile || !roomId) return;
    setIsSaving(true);
    try {
      if (!await saveSnapshot()) throw new Error('No file saved');
      toast({ title: "Saved", description: `${activeFile.name} saved` });
    } catch {
      toast({ title: "Error", description: "Save failed. Your local changes are still available to retry.", variant: "destructive" });
    }
    finally { setIsSaving(false); }
  }, [activeFile, roomId, toast, saveSnapshot]);

  useEffect(() => {
    if (syncStatus !== 'saved' || hasUnsyncedChanges || !activeFile?.isDirty) return;
    const clear = (file: RoomFile) => file.id === activeFile.id ? { ...file, isDirty: false } : file;
    setFiles(prev => prev.map(clear));
    setOpenFiles(prev => prev.map(clear));
    setActiveFile(prev => prev && clear(prev));
  }, [activeFile, syncStatus, hasUnsyncedChanges]);

  const handleCreateFile = useCallback(async () => {
    if (!newFileName.trim() || !roomId || !user || !await canLeaveFile()) return;
    const language = getLanguageFromFileName(newFileName);
    try {
      const { data, error } = await supabase.from('collaboration_files')
        .insert([{ room_id: roomId, name: newFileName, path: `/${newFileName}`, content: '', language, created_by: user.id }])
        .select().single();
      if (error) throw error;
      const file: RoomFile = { id: data.id, name: data.name, path: data.path, content: '', language };
      setFiles(prev => [...prev, file]);
      setOpenFiles(prev => [...prev, file]);
      setActiveFile(file);
      setMobileSidebar(false);
      setShowNewFileDialog(false);
      setNewFileName('');
      toast({ title: "Created", description: `${newFileName} created` });
    } catch { toast({ title: "Error", description: "Failed to create file", variant: "destructive" }); }
  }, [newFileName, roomId, user, toast, canLeaveFile]);

  const handleDeleteFile = useCallback(async (fileId: string) => {
    try {
      if (!roomId || (activeFile?.id === fileId && !await canLeaveFile())) return;
      const { error } = await supabase.from('collaboration_files').delete()
        .eq('id', fileId).eq('room_id', roomId).select('id').single();
      if (error) throw error;
      setFiles(prev => prev.filter(f => f.id !== fileId));
      setOpenFiles(prev => prev.filter(f => f.id !== fileId));
      if (activeFile?.id === fileId) setActiveFile(null);
    } catch { toast({ title: "Error", description: "Delete failed", variant: "destructive" }); }
  }, [activeFile, roomId, canLeaveFile, toast]);

  const handleRunCode = useCallback(async () => {
    if (!activeFile) return;
    setShowTerminal(true);
    setIsRunning(true);
    setTerminalOutput(prev => [...prev, `\n$ run ${activeFile.name}`, '']);
    try {
      const result = await executeCode(activeFile.content, activeFile.language, stdinInput);
      setTerminalOutput(prev => [
        ...prev,
        result.success
          ? `✓ Done (${result.executionTime}ms)\n${result.output}`
          : `✗ Error (${result.executionTime}ms)\n${result.error}`,
        '',
      ]);
    } catch (err) {
      setTerminalOutput(prev => [...prev, `Error: ${err instanceof Error ? err.message : 'Unknown'}`, '']);
    } finally { setIsRunning(false); }
  }, [activeFile, stdinInput]);

  const handleDownloadFile = useCallback(() => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = activeFile.name; a.click();
    URL.revokeObjectURL(url);
  }, [activeFile]);

  const generateInviteCode = async () => {
    if (roomId && await prepareInvite(roomId, room?.created_by === user?.id)) setShowShareDialog(true);
  };

  const handleCopyRoomId = useCallback(() => {
    if (!roomId) return;
    navigator.clipboard.writeText(`${window.location.origin}/collaborate/${roomId}`);
    setCopiedRoomId(true);
    setTimeout(() => setCopiedRoomId(false), 2000);
  }, [roomId]);

  const handleDeleteRoom = useCallback(async () => {
    if (!roomId) return;
    try {
      await supabase.from('room_participants').delete().eq('room_id', roomId);
      await supabase.from('collaboration_files').delete().eq('room_id', roomId);
      await supabase.from('collaboration_code').delete().eq('room_id', roomId);
      await supabase.from('room_messages').delete().eq('room_id', roomId);
      await supabase.from('room_invitations').delete().eq('room_id', roomId);
      await supabase.from('collaboration_rooms').delete().eq('id', roomId);
      navigate('/collaborate');
    } catch { toast({ title: "Error", description: "Delete failed", variant: "destructive" }); }
  }, [roomId, navigate, toast]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if(preferencesOpen)return;
      if(mod&&e.key===','){e.preventDefault();setSearchMode(null);setProblemsOpen(false);setPreferencesOpen(true);return;}
      if (mod && e.shiftKey && e.key.toLowerCase()==='m'&&activeFile) {e.preventDefault();setSearchMode(null);setProblemsOpen(v=>!v);return;}
      if(problemsOpen)return;
      if (mod && e.key === 's') { e.preventDefault(); handleSaveFile(); }
      if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); setSearchMode(e.shiftKey?'Commands':'Files'); }
      if (mod && e.shiftKey && e.key.toLowerCase()==='f'){e.preventDefault();setSearchMode('Search');}
      if (mod && e.key==='Enter'&&!isRunning&&!searchMode&&editorRef.current?.hasTextFocus()){e.preventDefault();void handleRunCode();}
      if (mod && e.key === 'n') { e.preventDefault(); setShowNewFileDialog(true); }
      if (mod && e.key === '`') { e.preventDefault(); setShowTerminal(p => !p); }
      if (mod && e.key === 'b') { e.preventDefault(); toggleSidebar(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleSaveFile, toggleSidebar,handleRunCode,isRunning,searchMode,problemsOpen,activeFile,preferencesOpen]);

  // ─── Derived state ─────────────────────────────────
  const isOwner = room?.created_by === user?.id;

  const presenceSummary = useMemo(() => summarizePresence(presence, participants, user?.id),
    [presence, participants, user?.id]);
  const typingUsers = presenceSummary.typing;
  const getParticipantStatus = (id: string) => presenceSummary.states.get(id) ?? 'offline';

  // ─── Loading / Not Found ────────────────────────────
  if (loading) return <PageLoader />;

  if (!room || !isParticipant) {
    return (
      <div className="min-h-screen bg-[#1e1e1e] flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl text-white mb-4">{roomFailure ?? 'Room not found'}</h1>
          {roomFailure && <Button className="mr-2" onClick={() => setAttempt(n => n + 1)}>Try again</Button>}
          <Button onClick={() => navigate('/collaborate')}><ArrowLeft className="h-4 w-4 mr-2" />Back</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh flex flex-col bg-[#1e1e1e] text-white overflow-hidden">
      {/* ─── Title Bar ───────────────────────────────── */}
      <div className="relative max-md:flex-col max-md:h-auto max-md:px-1.5 max-md:[&_button]:h-11 h-12 bg-[#323233] border-b border-[#3c3c3c] flex items-center justify-between px-3 flex-shrink-0">
        <div className="flex items-center gap-2 max-md:w-full max-md:pr-16 max-md:gap-1">
          <Button variant="ghost" size="sm" onClick={async () => { if (await canLeaveFile()) navigate('/collaborate'); }}
            className="text-gray-300 hover:text-white hover:bg-[#464647] h-8">
            <ArrowLeft className="h-4 w-4 mr-1" /> Exit
          </Button>
          <div className="h-4 w-px bg-[#555]" />
          <Button variant="ghost" size="sm" aria-label="Room files" aria-expanded={showSidebar} onClick={toggleSidebar}
            className="text-gray-400 hover:text-white hover:bg-[#464647] h-8 w-8 p-0">
            {showSidebar ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
          </Button>
          <span className="font-semibold text-sm truncate max-w-[200px] min-w-0">{room.name}</span>
          {room.is_private && (
            <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-400 h-5">Private</Badge>
          )}
        </div>

        <div className="flex items-center gap-1 max-md:w-full max-md:justify-between max-md:gap-0 max-md:[&>button]:w-11 max-md:[&>div.h-4]:hidden">
          {/* Typing indicator */}
          {typingUsers.size > 0 && (
            <span className="text-[11px] text-gray-400 animate-pulse mr-2 max-lg:hidden">
              {Array.from(typingUsers).slice(0, 2).join(', ')} typing...
            </span>
          )}

          {/* Presence avatars */}
          <TooltipProvider>
            <div className="flex items-center gap-1 mr-1 max-md:absolute max-md:top-0 max-md:right-0">
              <Button variant="ghost" size="sm" aria-label="Room members" aria-expanded={showSidebar && showParticipantsPanel}
                onClick={() => {
                  if (!showSidebar) toggleSidebar();
                  setShowParticipantsPanel(!showSidebar || !showParticipantsPanel);
                }}
                className={cn("h-8 px-2 text-gray-300 hover:text-white hover:bg-[#464647]", showParticipantsPanel && "bg-[#464647]")}>
                <Users className="h-4 w-4 mr-1" />
                <span className="text-xs">
                  <span className="text-emerald-400">{presenceSummary.online}</span>
                  {presenceSummary.away > 0 && <span className="text-amber-400">/{presenceSummary.away}</span>}
                  <span className="text-gray-500">/{presenceSummary.total}</span>
                </span>
              </Button>

              <div className="hidden lg:flex -space-x-1.5 ml-1">
                {participants.slice(0, 5).map(p => {
                  const status = getParticipantStatus(p.user_id);
                  const name = p.profile?.display_name || p.profile?.username || 'U';
                  return (
                    <Tooltip key={p.id}>
                      <TooltipTrigger asChild>
                        <div className="relative">
                          <Avatar className="h-7 w-7 border-2 border-[#323233]">
                            <AvatarFallback className="text-[10px] font-bold bg-gradient-to-br from-blue-600 to-violet-600 text-white">
                              {name[0].toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className={cn(
                            "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#323233]",
                            statusColors[status] || statusColors.offline
                          )} />
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="bg-[#252526] border-[#555] text-white">
                        <p className="font-medium text-sm">{name}</p>
                        <p className="text-[11px] text-gray-400 flex items-center gap-1">
                          <Circle className={cn("h-2 w-2 fill-current", status === 'online' ? 'text-emerald-500' : status === 'away' ? 'text-amber-500' : 'text-gray-500')} />
                          {statusLabels[status]} • {p.role}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
                {participants.length > 5 && (
                  <div className="w-7 h-7 rounded-full bg-[#464647] flex items-center justify-center text-[10px] border-2 border-[#323233]">
                    +{participants.length - 5}
                  </div>
                )}
              </div>
            </div>
          </TooltipProvider>

          <div className="h-4 w-px bg-[#555]" />

          {/* Action buttons */}
          <TooltipProvider>
            <Tooltip><TooltipTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Share room" onClick={generateInviteCode} disabled={generatingCode}
                className="text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0">
                {generatingCode ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
              </Button>
            </TooltipTrigger><TooltipContent className="bg-[#252526] border-[#555]">Share Room</TooltipContent></Tooltip>

            <Tooltip><TooltipTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Room chat" aria-expanded={showChat} onClick={() => { setMobileSidebar(false); setShowChat(p => !p); }}
                className={cn("text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0", showChat && "bg-[#464647]")}>
                <MessageSquare className="h-4 w-4" />
              </Button>
            </TooltipTrigger><TooltipContent className="bg-[#252526] border-[#555]">Chat</TooltipContent></Tooltip>

            <Tooltip><TooltipTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Quick open" onClick={() => setSearchMode('Files')}
                className="text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0">
                <Search className="h-4 w-4" />
              </Button>
            </TooltipTrigger><TooltipContent className="bg-[#252526] border-[#555]">Quick Open (⌘P)</TooltipContent></Tooltip>

            <Tooltip><TooltipTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Save file" onClick={handleSaveFile} disabled={!activeFile?.isDirty || isSaving}
                className="text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0">
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              </Button>
            </TooltipTrigger><TooltipContent className="bg-[#252526] border-[#555]">Save (⌘S)</TooltipContent></Tooltip>

            <Tooltip><TooltipTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Run code" onClick={handleRunCode} disabled={!activeFile || isRunning}
                className="text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0">
                {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              </Button>
            </TooltipTrigger><TooltipContent className="bg-[#252526] border-[#555]">Run Code</TooltipContent></Tooltip>

            <Tooltip><TooltipTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Toggle terminal" onClick={() => setShowTerminal(p => !p)}
                className={cn("text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0", showTerminal && "bg-[#464647]")}>
                <Terminal className="h-4 w-4" />
              </Button>
            </TooltipTrigger><TooltipContent className="bg-[#252526] border-[#555]">Terminal (⌘`)</TooltipContent></Tooltip>

            {activeFile && !mobile && (
              <Tooltip><TooltipTrigger asChild>
                <Button variant="ghost" size="sm" aria-label="Download file" onClick={handleDownloadFile}
                  className="text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0">
                  <Download className="h-4 w-4" />
                </Button>
              </TooltipTrigger><TooltipContent className="bg-[#252526] border-[#555]">Download File</TooltipContent></Tooltip>
            )}
          </TooltipProvider>

          {/* Settings */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Room settings" className="text-gray-300 hover:text-white hover:bg-[#464647] h-8 w-8 p-0">
                <Settings className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-[#252526] border-[#555]">
              <DropdownMenuItem className="text-gray-300" onClick={()=>setPreferencesOpen(true)}>Editor preferences</DropdownMenuItem>
              {import.meta.env.VITE_GITHUB_WORKSPACE==='true'&&room.is_private===true&&<DropdownMenuItem asChild>
                <a href={'/github?room='+room.id} target="_blank" rel="noopener noreferrer" className="text-gray-300">Room repositories ↗</a>
              </DropdownMenuItem>}
              {mobile && activeFile && <DropdownMenuItem onClick={handleDownloadFile}>
                <Download className="h-4 w-4 mr-2" /> Download file
              </DropdownMenuItem>}
              <DropdownMenuItem className="text-gray-300 hover:bg-[#094771] hover:text-white focus:bg-[#094771] focus:text-white" onClick={handleCopyRoomId}>
                {copiedRoomId ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
                Copy Room Link
              </DropdownMenuItem>
              <DropdownMenuItem className="text-gray-300 hover:bg-[#094771] hover:text-white focus:bg-[#094771] focus:text-white" onClick={() => setShowSettingsDialog(true)}>
                <UserCog className="h-4 w-4 mr-2" /> Room Info
              </DropdownMenuItem>
              {isOwner && (
                <>
                  <DropdownMenuSeparator className="bg-[#555]" />
                  <DropdownMenuItem className="text-red-400 hover:bg-red-900/30 hover:text-red-300 focus:bg-red-900/30 focus:text-red-300" onClick={() => setShowDeleteDialog(true)}>
                    <Trash2 className="h-4 w-4 mr-2" /> Delete Room
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ─── Main Content ────────────────────────────── */}
      <div className="flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal" className="relative">
          {/* Sidebar */}
          {showSidebar && (
            <>
              <ResizablePanel defaultSize={18} minSize={14} maxSize={28} className="max-md:absolute max-md:inset-0 max-md:z-10 max-md:w-full">
                <div className="h-full bg-[#252526] border-r border-[#3c3c3c] flex flex-col">
                  <div className="h-9 flex items-center justify-between px-3 border-b border-[#3c3c3c]">
                    <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Explorer</span>
                    <Button variant="ghost" size="icon" aria-label="New file" className="h-6 w-6 max-md:h-9 max-md:w-11 text-gray-400 hover:text-white hover:bg-[#37373d]"
                      onClick={() => setShowNewFileDialog(true)}>
                      <FilePlus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <ScrollArea className="flex-1">
                    <div className="py-1">
                      {files.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <FileCode className="h-8 w-8 mx-auto mb-2 text-gray-600" />
                          <p className="text-xs text-gray-500 mb-2">No files yet</p>
                          <Button variant="ghost" size="sm" onClick={() => setShowNewFileDialog(true)} className="text-gray-400 text-xs">
                            <FilePlus className="h-3.5 w-3.5 mr-1" /> New File
                          </Button>
                        </div>
                      ) : (
                        files.map(file => (
                          <div key={file.id}
                            className={cn(
                              "flex items-center gap-1.5 px-3 py-[5px] cursor-pointer hover:bg-[#2a2d2e] group text-[13px]",
                              activeFile?.id === file.id && 'bg-[#37373d]'
                            )}>
                            <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 text-left max-md:min-h-10"
                              aria-current={activeFile?.id === file.id ? 'true' : undefined}
                              onClick={() => handleFileSelect(file)}>
                              {getFileIcon(file.name, !!file.isFolder)}
                              <span className="text-gray-300 flex-1 truncate">{file.name}</span>
                            </button>
                            {file.isDirty && <Circle className="h-2 w-2 fill-white text-white flex-shrink-0" />}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon"
                                  aria-label={`Options for ${file.name}`} className="h-5 w-5 max-md:h-9 max-md:w-10 md:opacity-0 focus:opacity-100 group-hover:opacity-100 text-gray-400 hover:text-white hover:bg-[#37373d]"
                                  onClick={e => e.stopPropagation()}>
                                  <MoreVertical className="h-3 w-3" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent className="bg-[#3c3c3c] border-[#555]">
                                <DropdownMenuItem className="text-gray-300 hover:bg-[#094771] hover:text-white focus:bg-[#094771] focus:text-white"
                                  onClick={() => handleDeleteFile(file.id)}>
                                  <Trash2 className="h-4 w-4 mr-2" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>

                  {/* Participants panel in sidebar */}
                  {showParticipantsPanel && (
                    <div className="border-t border-[#3c3c3c]">
                      <div className="h-8 flex items-center px-3 border-b border-[#3c3c3c]">
                        <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Participants</span>
                      </div>
                      <ScrollArea className="max-h-[200px]">
                        <div className="py-1">
                          {participants.map(p => {
                            const status = getParticipantStatus(p.user_id);
                            const name = p.profile?.display_name || p.profile?.username || 'User';
                            const isMe = p.user_id === user?.id;
                            return (
                              <div key={p.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-[#2a2d2e]">
                                <div className="relative">
                                  <Avatar className="h-6 w-6">
                                    <AvatarFallback className="text-[10px] bg-gradient-to-br from-blue-600 to-violet-600 text-white">
                                      {name[0].toUpperCase()}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className={cn(
                                    "absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#252526]",
                                    statusColors[status]
                                  )} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1">
                                    <span className="text-xs text-gray-300 truncate">{name}</span>
                                    {isMe && <span className="text-[10px] text-gray-500">(you)</span>}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <span className={cn("text-[10px]",
                                      status === 'online' ? 'text-emerald-400' :
                                      status === 'away' ? 'text-amber-400' : 'text-gray-500'
                                    )}>{statusLabels[status]}</span>
                                    <span className="text-[10px] text-gray-600">• {p.role}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </ScrollArea>
                    </div>
                  )}
                </div>
              </ResizablePanel>
              <ResizableHandle className="max-md:hidden w-[3px] bg-[#3c3c3c] hover:bg-[#094771] transition-colors" />
            </>
          )}

          {/* Editor Area */}
          <ResizablePanel defaultSize={showSidebar ? 82 : 100} className={cn("max-md:!flex-none max-md:w-full", (showSidebar || showChat) && "max-md:invisible")}>
            <ResizablePanelGroup direction="vertical">
              <ResizablePanel defaultSize={showTerminal ? 70 : 100}>
                <div className="h-full flex flex-col">
                  {/* Tabs */}
                  {openFiles.length > 0 && (
                    <div className="h-[35px] max-md:h-11 bg-[#252526] flex items-center overflow-x-auto border-b border-[#3c3c3c] scrollbar-none">
                      {openFiles.map(file => (
                        <div key={file.id}
                          className={cn(
                            "flex items-center gap-1.5 px-3 h-full cursor-pointer border-r border-[#3c3c3c] group min-w-max text-[13px]",
                            activeFile?.id === file.id
                              ? 'bg-[#1e1e1e] border-t-2 border-t-[#094771]'
                              : 'bg-[#2d2d2d] hover:bg-[#2a2d2e]'
                          )}>
                          <button type="button" className="flex h-full items-center gap-1.5"
                            aria-current={activeFile?.id === file.id ? 'true' : undefined}
                            onClick={() => handleFileSelect(file)}>
                            {getFileIcon(file.name, false)}
                            <span className="text-gray-300">{file.name}</span>
                          </button>
                          {file.isDirty && <Circle className="h-1.5 w-1.5 fill-white text-white" />}
                          <button
                            aria-label={`Close ${file.name}`} className="ml-0.5 p-0.5 max-md:p-2 rounded hover:bg-[#3c3c3c] md:opacity-0 focus:opacity-100 group-hover:opacity-100"
                            onClick={e => handleFileClose(file.id, e)}>
                            <X className="h-3 w-3 text-gray-400" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Monaco Editor */}
                  <div className="flex-1 overflow-hidden">
                    {activeFile ? (
                      <Editor
                        key={activeFile.id}
                        height="100%"
                        loading={<div role="status" className="text-zinc-400 text-sm p-5">Opening {activeFile.name}…</div>}
                        path={activeFile.path || activeFile.name}
                        language={activeFile.language}
                        defaultValue=""
                        onChange={handleCodeChange}
                        onMount={handleEditorMount}
                        theme="vs-dark"
                        options={{
                          fontSize: settings.font??(mobile ? 16 : 14),
                          fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                          fontLigatures: true,
                          minimap: { enabled: !mobile&&settings.minimap, scale: 2 },
                          lineNumbers: settings.lineNumbers?'on':'off',
                          wordWrap: settings.wrap?'on':'off',
                          automaticLayout: true,
                          scrollBeyondLastLine: false,
                          padding: { top: 12 },
                          cursorBlinking: reducedMotion?'solid':'smooth',
                          cursorSmoothCaretAnimation: reducedMotion?'off':'on',
                          smoothScrolling: !reducedMotion,
                          formatOnPaste: settings.paste,
                          tabSize: settings.indent,
                          detectIndentation:false,
                          bracketPairColorization: { enabled: true },
                          guides: { bracketPairs: true, indentation: true },
                          renderLineHighlight: 'all',
                          stickyScroll: { enabled: settings.sticky },
                        }}
                      />
                    ) : (
                      <div className="h-full flex items-center justify-center">
                        <div className="text-center text-gray-600">
                          <FileCode className="h-16 w-16 mx-auto mb-4 opacity-30" />
                          <p className="text-lg mb-1 text-gray-500">No file open</p>
                          <p className="text-sm text-gray-600">Select a file from the explorer or create a new one</p>
                          <div className="mt-4 flex gap-2 justify-center">
                            <Button variant="outline" size="sm" onClick={() => setShowNewFileDialog(true)}
                              className="border-[#555] text-gray-400 hover:bg-[#37373d]">
                              <FilePlus className="h-4 w-4 mr-1" /> New File
                            </Button>
                          </div>
                          <p className="text-[11px] mt-4 text-gray-700">
                            ⌘N New File • ⌘P Quick Open • ⌘S Save • ⌘` Terminal
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </ResizablePanel>

              {/* Terminal */}
              {showTerminal && (
                <>
                  <ResizableHandle className="h-[3px] bg-[#3c3c3c] hover:bg-[#094771] transition-colors" />
                  <ResizablePanel defaultSize={30} minSize={15}>
                    <div className="h-full bg-[#1e1e1e] border-t border-[#3c3c3c] flex flex-col">
                      <div className="h-9 bg-[#252526] flex items-center justify-between px-3 border-b border-[#3c3c3c]">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-1.5">
                            <Terminal className="h-3.5 w-3.5 text-gray-400" />
                            <span className="text-xs text-gray-300">Terminal</span>
                          </div>
                          <Button variant="ghost" size="sm"
                            className={cn("h-6 px-2 text-[11px]",
                              showStdinPanel ? "text-blue-400 bg-blue-500/10" : "text-gray-400 hover:text-white hover:bg-[#37373d]"
                            )}
                            onClick={() => setShowStdinPanel(!showStdinPanel)}>
                            stdin
                          </Button>
                          <Button variant="ghost" size="sm"
                            className="h-6 px-2 text-[11px] text-gray-400 hover:text-white hover:bg-[#37373d]"
                            onClick={() => setTerminalOutput([])}>
                            <RefreshCw className="h-3 w-3 mr-1" /> Clear
                          </Button>
                        </div>
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-gray-400 hover:text-white hover:bg-[#37373d]"
                          onClick={() => setShowTerminal(false)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      {showStdinPanel && (
                        <div className="p-2 border-b border-[#3c3c3c] bg-[#252526]">
                          <Textarea placeholder="stdin input..." value={stdinInput}
                            onChange={e => setStdinInput(e.target.value)}
                            className="font-mono text-xs min-h-[40px] bg-[#1e1e1e] border-[#555] text-gray-300 resize-none" />
                        </div>
                      )}
                      <ScrollArea className="flex-1">
                        <div className="p-3 font-mono text-xs text-gray-300 whitespace-pre-wrap">
                          {terminalOutput.length === 0
                            ? <span className="text-gray-600">Terminal ready. Press Run (▶) to execute code.</span>
                            : terminalOutput.map((line, i) => (
                              <div key={i} className={
                                line.startsWith('✗') || line.startsWith('Error') ? 'text-red-400' :
                                line.startsWith('✓') ? 'text-emerald-400' :
                                line.startsWith('$') ? 'text-blue-400' : ''
                              }>{line || <br />}</div>
                            ))}
                        </div>
                      </ScrollArea>
                    </div>
                  </ResizablePanel>
                </>
              )}
            </ResizablePanelGroup>
          </ResizablePanel>

          {/* Chat Panel */}
          {showChat && (
            <>
              <ResizableHandle className="max-md:hidden w-[3px] bg-[#3c3c3c] hover:bg-[#094771] transition-colors" />
              <ResizablePanel defaultSize={22} minSize={18} maxSize={35} className="max-md:absolute max-md:inset-0 max-md:z-10 max-md:w-full">
                <RoomChat roomId={roomId || ''} isOpen={showChat} onClose={() => setShowChat(false)} />
              </ResizablePanel>
            </>
          )}
        </ResizablePanelGroup>
      </div>

      {syncStatus === 'conflict' && (
        <div role="alert" className="flex flex-wrap items-center gap-3 bg-amber-100 px-3 py-2 text-sm text-amber-950">
          The saved file changed. Download your edits before reloading to compare versions.
          <Button size="sm" onClick={() => {
            const content = editorRef.current?.getValue() ?? activeFile?.content ?? '';
            const href = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
            const link = document.createElement('a');
            link.href = href;
            link.download = (activeFile?.name || 'file') + '.local.txt';
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(href), 1000);
          }}>Download my edits</Button>
        </div>
      )}
      {/* ─── Status Bar ──────────────────────────────── */}
      <div className="h-9 sm:h-7 bg-[#242427] border-t border-[#38383b] flex items-center justify-between px-3 text-[11px] text-white/90 flex-shrink-0 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            {syncStatus === 'offline' || syncStatus === 'error'
              ? <WifiOff className="h-3 w-3" />
              : <Wifi className="h-3 w-3" />}
            <span>
              {syncStatus === 'connecting' && 'Connecting…'}
              {syncStatus === 'synced' && (hasUnsyncedChanges ? 'Unsaved edits' : 'Live')}
              {syncStatus === 'saving' && 'Saving…'}
              {syncStatus === 'saved' && 'All changes saved'}
              {syncStatus === 'offline' && 'Reconnecting…'}
              {syncStatus === 'error' && 'Save failed'}
              {syncStatus === 'conflict' && 'Save conflict'}
            </span>
          </div>
          {activeFile&&<button aria-label="Show problems" title="Problems (Ctrl+Shift+M)" className="rounded px-1 h-full hover:bg-white/10" onClick={()=>setProblemsOpen(true)}>Problems · {problems.length}</button>}
          <span>{activeFile?.language || 'No file'}</span>
          {activeFile && <span className="hidden sm:inline">Ln {editorCursorInfo.line}, Col {editorCursorInfo.col}</span>}
        </div>
        <div className="hidden md:flex items-center gap-3">
          {collaborators.length > 0 && (
            <div className="flex items-center gap-1">
              <Eye className="h-3 w-3" />
              <span>{collaborators.length} editing</span>
              <div className="flex -space-x-1 ml-1">
                {collaborators.slice(0, 3).map(c => (
                  <div key={c.id} className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[7px] font-bold border border-white/40"
                    style={{ backgroundColor: c.color }} title={c.name}>
                    {c.name[0]}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-1">
            <Circle className="h-2 w-2 fill-emerald-400 text-emerald-400" />
            <span>{presenceSummary.online} online</span>
          </div>
          <span>UTF-8</span>
          <button onClick={()=>setPreferencesOpen(true)}>Spaces: {settings.indent}</button>
        </div>
      </div>

      {/* ─── Dialogs ─────────────────────────────────── */}
      {/* New File */}
      <Dialog open={showNewFileDialog} onOpenChange={setShowNewFileDialog}>
        <DialogContent className="bg-[#252526] border-[#555]">
          <DialogHeader>
            <DialogTitle className="text-white">Create New File</DialogTitle>
            <DialogDescription className="text-gray-400">Enter file name with extension</DialogDescription>
          </DialogHeader>
          <Input value={newFileName} onChange={e => setNewFileName(e.target.value)}
            placeholder="index.js" className="bg-[#3c3c3c] border-[#555] text-white"
            autoFocus onKeyDown={e => e.key === 'Enter' && handleCreateFile()} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewFileDialog(false)} className="border-[#555] text-gray-300">Cancel</Button>
            <Button onClick={handleCreateFile}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {preferencesOpen&&<EditorPreferences preferences={preferences} close={()=>setPreferencesOpen(false)}/>}
      {activeFile&&problemsOpen&&<RoomProblems markers={problems} file={activeFile.name} close={()=>setProblemsOpen(false)} go={marker=>{
        setProblemsOpen(false);
        const editor=editorInstance?.fileId===activeFile.id?editorInstance.editor:null;
        if(!editor)return;
        editor.setSelection(marker);
        editor.revealLineInCenter(marker.startLineNumber);
        editor.focus();
      }}/>}
      {searchMode&&<WorkspaceSearch key={searchMode} switchMode={setSearchMode} files={files} mode={searchMode} close={()=>setSearchMode(null)}
        open={(file,line=1,column=1)=>{
          jump.current={id:file.id,line,column};
          void handleFileSelect(file);
        }}
        commands={{
          'Quick open':()=>setSearchMode('Files'),
          'Search workspace':()=>setSearchMode('Search'),
          ...(activeFile?{
            'Show problems':()=>setProblemsOpen(true),
            'Go to line':()=>void editorRef.current?.getAction('editor.action.gotoLine')?.run(),
            'Find and replace':()=>void editorRef.current?.getAction('editor.action.startFindReplaceAction')?.run(),
            'Format document':()=>void editorRef.current?.getAction('editor.action.formatDocument')?.run(),
          }:{}),
          'Editor preferences':()=>setPreferencesOpen(true),
          'Toggle explorer':toggleSidebar,
          'Toggle output':()=>setShowTerminal(v=>!v),
          'Toggle chat':()=>{setMobileSidebar(false);setShowChat(v=>!v)},
          ...(activeFile?{'Download current file':handleDownloadFile}:{}),
          ...(activeFile&&!isRunning?{'Run current file':()=>void handleRunCode()}:{}),
        }}/>}
      {/* Share */}
      <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
        <DialogContent className="bg-[#252526] border-[#555]">
          <DialogHeader>
            <DialogTitle className="text-white">Share Room</DialogTitle>
            <DialogDescription className="text-gray-400">Share this code to invite others</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input aria-label="Invitation code" value={inviteCode} readOnly className="font-mono text-lg tracking-widest text-center bg-[#3c3c3c] border-[#555] text-white" />
              <Button aria-label="Copy invitation link" disabled={!inviteCode} onClick={copyInviteCode} variant="outline" className="border-[#555]">
                {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-xs text-gray-400 text-center">
              {inviteCode ? <>{window.location.origin}/collaborate/join?code={inviteCode}
                {expires && <span className="block">Expires {new Date(expires).toLocaleString()}</span>}
              </> : 'Invitation expired. Reopen Share room for a new code.'}
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Room */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent className="bg-[#252526] border-[#555]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">Delete Room</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-400">
              This will permanently delete the room, all files, messages and participants.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#555] text-gray-300">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteRoom} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Room Info */}
      <Dialog open={showSettingsDialog} onOpenChange={setShowSettingsDialog}>
        <DialogContent className="bg-[#252526] border-[#555]">
          <DialogHeader>
            <DialogTitle className="text-white">Room Information</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div><Label className="text-gray-500 text-[11px]">Room Name</Label><p className="text-white text-sm">{room?.name}</p></div>
            <div><Label className="text-gray-500 text-[11px]">Visibility</Label><p className="text-white text-sm">{room?.is_private ? 'Private' : 'Public'}</p></div>
            <div><Label className="text-gray-500 text-[11px]">Participants</Label>
              <p className="text-white text-sm">{presenceSummary.total} ({presenceSummary.online} online, {presenceSummary.away} away)</p></div>
            <div><Label className="text-gray-500 text-[11px]">Files</Label><p className="text-white text-sm">{files.length}</p></div>
          </div>
          {room?.description && (
            <div><Label className="text-gray-500 text-[11px]">Description</Label><p className="text-white text-sm">{room.description}</p></div>
          )}
          <DialogFooter><Button onClick={() => setShowSettingsDialog(false)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CollaborationRoom;
