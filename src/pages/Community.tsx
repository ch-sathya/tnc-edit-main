import {FeedPlaceholder} from '@/components/PageLoader';
import { ScheduledList } from '@/components/community/Publishing';
import {RequestMembership} from '@/components/community/JoinRequests';
import {ModerationQueue} from '@/components/community/Moderation';
import {useReading} from '@/hooks/useReading';
import {postLink} from '@/lib/reading';
import {ClubFeed} from '@/components/ClubFeed';
import React, { useState } from 'react';
import Navigation from '@/components/Navigation';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Home, Users, Plus, Flame, Clock, TrendingUp, Settings as SettingsIcon, LogOut, UserPlus, Share2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator, BreadcrumbPage } from '@/components/ui/breadcrumb';
import CommunityGroupList from '@/components/CommunityGroupList';
import CreateGroupModal from '@/components/CreateGroupModal';
import GroupChat from '@/components/GroupChat';
import GroupMembersModal from '@/components/GroupMembersModal';
import GroupSettingsModal from '@/components/GroupSettingsModal';
import CommunityErrorBoundary from '@/components/CommunityErrorBoundary';
import PostCard from '@/components/community/PostCard';
import PostDetail from '@/components/community/PostDetail';
import CreatePostModal from '@/components/community/CreatePostModal';
import GroupSidebar from '@/components/community/GroupSidebar';
import { useCommunityGroup, useJoinCommunityGroup, useLeaveCommunityGroup } from '@/hooks/useCommunityGroups';
import { useCommunityPosts, CommunityPost } from '@/hooks/useCommunityPosts';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { CommunityGroup } from '@/types/community';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const Community = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const selectedGroupId = searchParams.get('group');
  const [activeView, setActiveView] = useState<'posts' | 'chat'>('posts');
  const [showCreatePostModal, setShowCreatePostModal] = useState(false);
  const selectedPostId = searchParams.get('post');
  const setSelectedPostId = (post: string | null) => {
    if (selectedGroupId) setSearchParams(post ? {group: selectedGroupId, post} : {group: selectedGroupId});
  };
  const [sortBy, setSortBy] = useState<'hot' | 'new' | 'top'>('hot');
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const { data: selectedGroup, isLoading: groupLoading, error: groupError } = useCommunityGroup(selectedGroupId || '');
  const { data: posts, isLoading: postsLoading } = useCommunityPosts(selectedGroupId || '', sortBy, selectedPostId);
  const {prefs}=useReading(user?.id);
  const visiblePosts=posts?.filter(p=>!prefs.hidden.includes(postLink(p.group_id,p.id)));
  const joinMutation = useJoinCommunityGroup();
  const leaveMutation = useLeaveCommunityGroup();

  const handleGroupSelect = (groupId: string) => {

    setSearchParams({ group: groupId });
    setActiveView('posts');
  };

  const handleBackToGroups = () => {

    setSearchParams({}, { replace: true });
  };

  const selectedPost = posts?.find(p => p.id === selectedPostId);

  const { data: myRole } = useQuery({
    queryKey: ['my-group-role', selectedGroupId, user?.id],
    enabled: !!selectedGroupId && !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('group_memberships')
        .select('role')
        .eq('group_id', selectedGroupId!)
        .eq('user_id', user!.id)
        .maybeSingle();
      return data?.role ?? null;
    },
  });

  const isMod = !!selectedGroup?.is_owner || ['owner', 'admin', 'moderator'].includes(myRole ?? '');

  const handleShareGroup = async () => {
    if (!selectedGroupId) return;
    const url = new URL('/community', window.location.origin);
    url.searchParams.set('group', selectedGroupId);
    try {
      await navigator.clipboard.writeText(url.toString());
      toast.success('Community link copied');
    } catch {
      toast.error('Could not copy the community link');
    }
  };

  if (selectedGroupId && groupLoading) {
    return <><Navigation /><main className="container mx-auto max-w-6xl px-4 py-12 text-center text-muted-foreground" ><FeedPlaceholder label="Loading community" /></main></>;
  }

  if (selectedGroupId && (groupError || !selectedGroup)) {
    return <><Navigation /><main className="container mx-auto max-w-6xl px-4 py-12 text-center">
      <h1 className="text-xl font-semibold">Community unavailable</h1>
      <p className="mt-2 text-muted-foreground">This community may have been removed or is not accessible.</p>
      <Button className="mt-4" onClick={handleBackToGroups}>Browse communities</Button>
    </main></>;
  }

  // Group view with Reddit-style posts
  if (selectedGroupId && selectedGroup) {
    return (
      <>
        <Navigation />
        <CommunityErrorBoundary feature="groups">
          <div className="min-h-screen mb-24 bg-transparent">
            {/* Group header banner */}
            <div className="border-b bg-card">
              <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4">
                <Breadcrumb>
                  <BreadcrumbList>
                    <BreadcrumbItem>
                      <BreadcrumbLink role="button" tabIndex={0} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.currentTarget.click(); } }} onClick={() => navigate('/')} className="flex items-center gap-1 cursor-pointer hover:text-foreground">
                        <Home className="h-4 w-4" />Home
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbLink role="button" tabIndex={0} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.currentTarget.click(); } }} onClick={handleBackToGroups} className="flex items-center gap-1 cursor-pointer hover:text-foreground">
                        <Users className="h-4 w-4" />Community
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbPage>{selectedGroup.name}</BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>

                <div className="mt-3 flex items-center justify-between">
                  <div>
                    <h1 className="text-2xl font-bold text-foreground">{selectedGroup.name}</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {selectedGroup.member_count || 0} members
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={handleShareGroup} aria-label="Copy community link">
                      <Share2 className="h-4 w-4 sm:mr-2" /><span className="hidden sm:inline">Share</span>
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleBackToGroups}>
                      <ArrowLeft className="h-4 w-4 mr-2" />Back
                    </Button>
                  </div>
                </div>

                {/* View tabs */}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant={activeView === 'posts' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => { setActiveView('posts'); setSelectedPostId(null); }}
                  >
                    Posts
                  </Button>
                  {selectedGroup.is_member && (
                    <Button
                      variant={activeView === 'chat' ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => setActiveView('chat')}
                    >
                      Chat
                    </Button>
                  )}
                  {import.meta.env.VITE_COMMUNITY_REVIEW==='true'&&user&&isMod&&<ModerationQueue key={selectedGroupId+user.id} group={selectedGroupId} id={user.id}/>}
                  {/* Mobile group controls (sidebar is hidden on small screens) */}
                  <div className="ml-auto flex gap-1 lg:hidden">
                    <Button variant="ghost" size="sm" aria-label="Members" onClick={() => setShowMembersModal(true)}>
                      <Users className="h-4 w-4" />
                    </Button>
                    {isMod && (
                      <Button variant="ghost" size="sm" aria-label="Group settings" onClick={() => setShowSettingsModal(true)}>
                        <SettingsIcon className="h-4 w-4" />
                      </Button>
                    )}
                    {selectedGroup.is_member ? (
                      !selectedGroup.is_owner && (
                        <Button variant="outline" size="sm" aria-label="Leave group" onClick={() => leaveMutation.mutate(selectedGroupId)}>
                          <LogOut className="h-4 w-4" />
                        </Button>
                      )
                    ) : (
                      import.meta.env.VITE_COMMUNITY_REVIEW==='true'&&selectedGroup.is_private!==false?<RequestMembership group={selectedGroupId}/>:
                      <Button size="sm" onClick={() => joinMutation.mutate(selectedGroupId)}>
                        <UserPlus className="h-4 w-4 mr-1" />Join
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4">
              {activeView === 'chat' && selectedGroup.is_member ? (
                <div className="max-w-3xl">
                  <GroupChat groupId={selectedGroupId} onBack={() => setActiveView('posts')} />
                </div>
              ) : (
                <div className="flex gap-6">
                  {/* Main feed */}
                  <div className="flex-1 min-w-0 space-y-3">
                    {selectedPostId && !selectedPost ? <div role="status">{postsLoading?"Loading discussion…":"Discussion unavailable"} <Button onClick={()=>setSelectedPostId(null)}>All posts</Button></div> : selectedPostId && selectedPost ? (
                      <PostDetail key={selectedPost.id+user?.id} post={selectedPost} member={selectedGroup.is_member} onBack={() => setSelectedPostId(null)} />
                    ) : (
                      <>
                        {/* Sort bar + create post */}
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center bg-card border rounded-lg p-1 gap-0.5">
                    <Button
                              variant={sortBy === 'hot' ? 'secondary' : 'ghost'}
                              size="sm"
                              className="h-7 px-3 text-xs gap-1.5"
                              onClick={() => setSortBy('hot')}
                      aria-pressed={sortBy === 'hot'}
                            >
                              <Flame className="h-3.5 w-3.5" />Hot
                            </Button>
                            <Button
                              variant={sortBy === 'new' ? 'secondary' : 'ghost'}
                              size="sm"
                              className="h-7 px-3 text-xs gap-1.5"
                              onClick={() => setSortBy('new')}
                              aria-pressed={sortBy === 'new'}
                            >
                              <Clock className="h-3.5 w-3.5" />New
                            </Button>
                            <Button
                              variant={sortBy === 'top' ? 'secondary' : 'ghost'}
                              size="sm"
                              className="h-7 px-3 text-xs gap-1.5"
                              onClick={() => setSortBy('top')}
                              aria-pressed={sortBy === 'top'}
                            >
                              <TrendingUp className="h-3.5 w-3.5" />Top
                            </Button>
                          </div>

                          {selectedGroup.is_member && (
                            <Button size="sm" onClick={() => setShowCreatePostModal(true)}>
                              <Plus className="h-4 w-4 mr-2" />Create Post
                            </Button>
                          )}
                        </div>

                        {import.meta.env.VITE_COMMUNITY_PUBLISHING === 'true' && selectedGroup.is_member && <ScheduledList group={selectedGroupId} />}
                        {/* Posts feed */}
                        {postsLoading ? (
                          <FeedPlaceholder label="Loading posts" />
                        ) : visiblePosts && visiblePosts.length > 0 ? (
                          <div className="space-y-2">
                            {visiblePosts.map(post => (
                              <PostCard
                                key={post.id}
                                post={post}
                                onOpenPost={(id) => setSelectedPostId(id)}
                                isMod={isMod}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-16 text-muted-foreground">
                            <p className="text-lg font-medium mb-2">{posts?.length?'Posts hidden':'No posts yet'}</p>
                            <p className="text-sm mb-4">{posts?.length?'Open Hidden in Community to restore posts.':'Be the first to start a discussion!'}</p>
                            {selectedGroup.is_member && (
                              <Button onClick={() => setShowCreatePostModal(true)}>
                                <Plus className="h-4 w-4 mr-2" />Create Post
                              </Button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Sidebar - hidden on mobile */}
                  <div className="hidden lg:block w-80 flex-shrink-0">
                    <GroupSidebar
                      group={selectedGroup}
                      onJoin={() => joinMutation.mutate(selectedGroupId)}
                      onLeave={() => leaveMutation.mutate(selectedGroupId)}
                      onSettings={() => setShowSettingsModal(true)}
                      onMembers={() => setShowMembersModal(true)}
                      onChat={() => setActiveView('chat')}
                    />
                  </div>
                </div>
              )}
              {activeView === 'posts' && (
                <details className="mt-4 rounded-lg border bg-card p-4 lg:hidden">
                  <summary className="cursor-pointer font-medium">About {selectedGroup.name}</summary>
                  <div className="mt-4">
                    <GroupSidebar
                      group={selectedGroup}
                      canModerate={isMod}
                      onJoin={() => joinMutation.mutate(selectedGroupId)}
                      onLeave={() => leaveMutation.mutate(selectedGroupId)}
                      onSettings={() => setShowSettingsModal(true)}
                      onMembers={() => setShowMembersModal(true)}
                      onChat={() => setActiveView('chat')}
                    />
                  </div>
                </details>
              )}
            </div>
          </div>

          {/* Modals */}
          <CreatePostModal key={selectedGroupId+user?.id}
            open={showCreatePostModal}
            onOpenChange={setShowCreatePostModal}
            groupId={selectedGroupId}
          />
          <GroupMembersModal
            open={showMembersModal}
            onOpenChange={setShowMembersModal}
            groupId={selectedGroupId}
            groupName={selectedGroup.name}
          />
          {selectedGroup && (
            <GroupSettingsModal
              open={showSettingsModal}
              onOpenChange={setShowSettingsModal}
              group={selectedGroup}
            />
          )}
        </CommunityErrorBoundary>
      </>
    );
  }

  // Group list view
  return (
    <>
      <Navigation />
      <CommunityErrorBoundary feature="groups">
        <main className="min-h-screen mb-24 bg-transparent p-3 sm:p-6">
          <div className="max-w-7xl mx-auto">
            <header className="mb-6">
              <button type="button" className="mb-3 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" onClick={() => navigate('/')}>
                <ArrowLeft className="size-4" /><span className="sm:hidden">Back</span><span className="hidden sm:inline">Home</span>
              </button>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Community</h1>
              <p className="text-muted-foreground mt-2 text-sm sm:text-base">
                Discover developer communities, share posts, and join live discussions
              </p>
            </header>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
              <ClubFeed id={user?.id??''} community/>
              <aside className="min-w-0">
            <CommunityGroupList onCreateGroup={() => setShowCreateModal(true)} onGroupSelect={handleGroupSelect} />
            </aside></div>
            <CreateGroupModal open={showCreateModal} onOpenChange={setShowCreateModal} />
          </div>
        </main>
      </CommunityErrorBoundary>
    </>
  );
};

export default Community;
