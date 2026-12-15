import {RequestMembership} from '@/components/community/JoinRequests';
import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useCommunityGroups, useJoinCommunityGroup, useLeaveCommunityGroup, useDeleteCommunityGroup } from '@/hooks/useCommunityGroups';
import { useAuth } from '@/hooks/useAuth';
import { Users, Crown, Plus, Trash2, UserMinus, UserPlus, AlertTriangle, MessageCircle, Settings, Search } from 'lucide-react';
import { CommunityGroup } from '@/types/community';
import { toast } from 'sonner';
import ConfirmationDialog from './ConfirmationDialog';
import GroupMembersModal from './GroupMembersModal';
import GroupSettingsModal from './GroupSettingsModal';
import { CommunityGroupListSkeleton } from '@/components/LoadingSkeletons';
import RetryHandler from '@/components/RetryHandler';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
interface CommunityGroupListProps {
  onCreateGroup?: () => void;
  onGroupSelect?: (groupId: string) => void;
}
interface ConfirmationState {
  open: boolean;
  type: 'delete' | 'leave' | null;
  groupId: string;
  groupName: string;
  isOwnerLeaving: boolean;
}
interface ModalState {
  membersModal: {
    open: boolean;
    group: CommunityGroup | null;
  };
  settingsModal: {
    open: boolean;
    group: CommunityGroup | null;
  };
}
const CommunityGroupList: React.FC<CommunityGroupListProps> = ({
  onCreateGroup,
  onGroupSelect
}) => {
  const {
    user
  } = useAuth();
  const {
    data: groups,
    isLoading,
    error,
    refetch
  } = useCommunityGroups();
  const joinGroupMutation = useJoinCommunityGroup();
  const leaveGroupMutation = useLeaveCommunityGroup();
  const deleteGroupMutation = useDeleteCommunityGroup();
  const errorHandler = useErrorHandler({
    showToast: true,
    retryable: true,
    maxRetries: 3
  });
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<'all' | 'joined'>('all');
  const [sort, setSort] = useState<'popular' | 'newest'>('popular');
  const [confirmation, setConfirmation] = useState<ConfirmationState>({
    open: false,
    type: null,
    groupId: '',
    groupName: '',
    isOwnerLeaving: false
  });
  const [modals, setModals] = useState<ModalState>({
    membersModal: {
      open: false,
      group: null
    },
    settingsModal: {
      open: false,
      group: null
    }
  });
  const visibleGroups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return [...(groups ?? [])]
      .filter(group => scope === 'all' || group.is_member || group.is_owner)
      .filter(group => !query || `${group.name} ${group.description ?? ''}`.toLocaleLowerCase().includes(query))
      .sort((a, b) => sort === 'popular'
        ? (b.member_count ?? 0) - (a.member_count ?? 0)
        : new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime());
  }, [groups, search, scope, sort]);
  const isEmpty = !groups || groups.length === 0;

  const handleJoinGroup = async (groupId: string) => {
    if (!user) {
      toast.error('You must be logged in to join a group');
      return;
    }
    setLoadingStates(prev => ({
      ...prev,
      [groupId]: true
    }));
    try {
      await joinGroupMutation.mutateAsync(groupId);
    } finally {
      setLoadingStates(prev => ({
        ...prev,
        [groupId]: false
      }));
    }
  };
  const handleLeaveGroup = (groupId: string, groupName: string, isOwner: boolean, memberCount: number) => {
    if (!user) {
      toast.error('You must be logged in to leave a group');
      return;
    }
    const isOwnerLeaving = isOwner && memberCount > 1;
    setConfirmation({
      open: true,
      type: 'leave',
      groupId,
      groupName,
      isOwnerLeaving
    });
  };
  const handleDeleteGroup = (groupId: string, groupName: string) => {
    if (!user) {
      toast.error('You must be logged in to delete a group');
      return;
    }
    setConfirmation({
      open: true,
      type: 'delete',
      groupId,
      groupName,
      isOwnerLeaving: false
    });
  };
  const executeAction = async () => {
    if (!confirmation.groupId || !confirmation.type) return;
    setLoadingStates(prev => ({
      ...prev,
      [confirmation.groupId]: true
    }));
    try {
      if (confirmation.type === 'delete') {
        await deleteGroupMutation.mutateAsync(confirmation.groupId);
      } else if (confirmation.type === 'leave') {
        await leaveGroupMutation.mutateAsync(confirmation.groupId);
      }
    } finally {
      setLoadingStates(prev => ({
        ...prev,
        [confirmation.groupId]: false
      }));
    }
  };
  const getConfirmationContent = () => {
    if (confirmation.type === 'delete') {
      return {
        title: 'Delete Community Group',
        description: `Are you sure you want to delete "${confirmation.groupName}"? This will permanently remove the group and all its messages. This action cannot be undone.`,
        confirmText: 'Delete Group',
        variant: 'destructive' as const
      };
    } else if (confirmation.type === 'leave') {
      if (confirmation.isOwnerLeaving) {
        return {
          title: 'Leave Community Group',
          description: `As the owner of "${confirmation.groupName}", ownership will be transferred to another member. You can rejoin later if needed.`,
          confirmText: 'Leave Group',
          variant: 'default' as const
        };
      } else {
        return {
          title: 'Leave Community Group',
          description: `Are you sure you want to leave "${confirmation.groupName}"? You can rejoin later if needed.`,
          confirmText: 'Leave Group',
          variant: 'default' as const
        };
      }
    }
    return {
      title: '',
      description: '',
      confirmText: 'Confirm',
      variant: 'default' as const
    };
  };
  if (isLoading) {
    return <CommunityGroupListSkeleton count={6} />;
  }
  if (error) {
    return <RetryHandler error={error} onRetry={async () => {
      await refetch();
    }} title="Failed to load community groups" description="There was an issue loading the community groups. This might be due to a network problem or server issue." maxRetries={3} showNetworkStatus={true}>
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl font-bold">Community Groups</h2>
          <Button onClick={onCreateGroup}>
            <Plus className="h-4 w-4 mr-2" />
            Create Group
          </Button>
        </div>
      </RetryHandler>;
  }
  return <section className="space-y-6" aria-labelledby="community-groups-heading">
      <div className="flex flex-col gap-4">
        <div>
          <h2 id="community-groups-heading" className="text-2xl font-bold">Discover communities</h2>
          <p className="text-muted-foreground text-sm mt-1">
            {isEmpty ? 'No groups available' : `${visibleGroups.length} of ${groups?.length ?? 0} communities`}
          </p>
        </div>
        <Button onClick={onCreateGroup} className="min-h-[44px] w-full sm:w-auto self-start sm:self-end" // Full width on mobile, auto on desktop
      aria-label="Create a new community group">
          <Plus className="h-4 w-4 mr-2" />
          <span className="sm:hidden">Create Group</span>
          <span className="hidden sm:inline">Create Group</span>
        </Button>
      </div>

      {!isEmpty && (
        <div className="grid gap-3 sm:max-lg:grid-cols-[minmax(0,1fr)_180px_180px]">
          <Input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search communities"
            aria-label="Search communities"
            className="pl-10"
          />
          <Select value={scope} onValueChange={(value: 'all' | 'joined') => setScope(value)}>
            <SelectTrigger aria-label="Community membership filter"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All communities</SelectItem>
              <SelectItem value="joined">My communities</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(value: 'popular' | 'newest') => setSort(value)}>
            <SelectTrigger aria-label="Sort communities"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="popular">Most members</SelectItem>
              <SelectItem value="newest">Recently created</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {isEmpty ? <Card role="region" aria-labelledby="empty-state-heading">
          <CardContent className="pt-6 text-center">
            <Users className="h-12 w-12 mx-auto text-muted-foreground mb-4" aria-hidden="true" />
            <h3 id="empty-state-heading" className="text-lg font-semibold mb-2">
              No Community Groups Yet
            </h3>
            <p className="text-muted-foreground mb-4">
              Be the first to create a community group and start connecting with other developers!
            </p>
            <Button onClick={onCreateGroup} className="min-h-[44px]" aria-label="Create your first community group">
              <Plus className="h-4 w-4 mr-2" />
              Create Your First Group
            </Button>
          </CardContent>
        </Card> : visibleGroups.length === 0 ? (
          <Card role="status"><CardContent className="py-10 text-center">
            <p className="font-medium">No communities match those filters</p>
            <p className="text-sm text-muted-foreground mt-1">Try another search or show all communities.</p>
          </CardContent></Card>
        ) : <div className="grid gap-4 grid-cols-1 sm:max-lg:grid-cols-2" aria-label="Community groups list">
          {visibleGroups.map(group => <GroupCard key={group.id} group={group} isLoading={loadingStates[group.id] || false} onJoin={() => handleJoinGroup(group.id)} onLeave={() => handleLeaveGroup(group.id, group.name, group.is_owner || false, group.member_count || 0)} onDelete={() => handleDeleteGroup(group.id, group.name)} onSelect={() => onGroupSelect?.(group.id)} onMembers={() => setModals(prev => ({
        ...prev,
        membersModal: {
          open: true,
          group
        }
      }))} onSettings={() => setModals(prev => ({
        ...prev,
        settingsModal: {
          open: true,
          group
        }
      }))} />)}
        </div>}

      <ConfirmationDialog open={confirmation.open} onOpenChange={open => setConfirmation(prev => ({
      ...prev,
      open
    }))} onConfirm={executeAction} loading={confirmation.groupId ? loadingStates[confirmation.groupId] : false} {...getConfirmationContent()} />

      {modals.membersModal.group && <GroupMembersModal open={modals.membersModal.open} onOpenChange={open => setModals(prev => ({
      ...prev,
      membersModal: {
        ...prev.membersModal,
        open
      }
    }))} groupId={modals.membersModal.group.id} groupName={modals.membersModal.group.name} />}

      {modals.settingsModal.group && <GroupSettingsModal open={modals.settingsModal.open} onOpenChange={open => setModals(prev => ({
      ...prev,
      settingsModal: {
        ...prev.settingsModal,
        open
      }
    }))} group={modals.settingsModal.group} />}
    </section>;
};
interface GroupCardProps {
  group: CommunityGroup;
  isLoading: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onDelete: () => void;
  onSelect?: () => void;
  onMembers?: () => void;
  onSettings?: () => void;
}
const GroupCard: React.FC<GroupCardProps> = ({
  group,
  isLoading,
  onJoin,
  onLeave,
  onDelete,
  onSelect,
  onMembers,
  onSettings,
}) => {
  const { user } = useAuth();

  const renderActionButton = () => {
    // Non-authenticated users see login prompt
    if (!user) {
      return (
        <Button variant="outline" disabled className="w-full min-h-[44px]" aria-label="Login required to join group">
          Login to Join
        </Button>
      );
    }

    if(import.meta.env.VITE_COMMUNITY_REVIEW==='true'&&!group.is_member&&!group.is_owner&&group.is_private!==false)return <RequestMembership group={group.id}/>;
    // Non-members see join button prominently
    if (!group.is_member && !group.is_owner) {
      return (
        <Button onClick={onJoin} disabled={isLoading} className="w-full min-h-[44px] bg-primary hover:bg-primary/90" aria-label={`Join group ${group.name}`}>
          <UserPlus className="h-4 w-4 mr-2" aria-hidden="true" />
          Join Group
        </Button>
      );
    }

    // Owner actions
    if (group.is_owner) {
      return (
        <Button variant="outline" onClick={onLeave} disabled={isLoading} className="w-full min-h-[44px]" aria-label={`Leave group ${group.name}`}>
          <UserMinus className="h-4 w-4 mr-2" aria-hidden="true" />
          Leave Group
        </Button>
      );
    }

    // Regular member actions
    return (
      <Button variant="outline" onClick={onLeave} disabled={isLoading} className="w-full min-h-[44px]" aria-label={`Leave group ${group.name}`}>
        <UserMinus className="h-4 w-4 mr-2" aria-hidden="true" />
        Leave Group
      </Button>
    );
  };
  return (
    <Card
      className="hover:shadow-md transition-shadow focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
      role="gridcell"
      aria-labelledby={`group-title-${group.id}`}
      aria-describedby={`group-description-${group.id} group-members-${group.id}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle id={`group-title-${group.id}`} className="text-base sm:text-lg line-clamp-2 flex-1">
            {group.name}
          </CardTitle>
          <div className="flex flex-col sm:flex-row gap-1 flex-shrink-0">
            {group.is_owner && (
              <Badge variant="secondary" className="text-xs">
                <Crown className="h-3 w-3 mr-1" aria-hidden="true" />
                Owner
              </Badge>
            )}
            {group.is_member && !group.is_owner && (
              <Badge variant="outline" className="text-xs">
                Member
              </Badge>
            )}
          </div>
        </div>
        <CardDescription id={`group-description-${group.id}`} className="line-clamp-3 text-sm">
          {group.description || 'No description provided'}
        </CardDescription>
      </CardHeader>

      <CardContent className="pb-3">
        <div
          id={`group-members-${group.id}`}
          className="flex items-center text-sm text-muted-foreground"
          aria-label={`${group.member_count || 0} members in this group`}
        >
          <Users className="h-4 w-4 mr-1" aria-hidden="true" />
          <span>
            {group.member_count || 0} {group.member_count === 1 ? 'member' : 'members'}
          </span>
        </div>
      </CardContent>

      <CardFooter className="pt-0 flex flex-col gap-2">
        {/* Member tools: Chat, Members, Settings (owner), Delete (owner) */}
        {group.is_member && (
          <div className="flex gap-2 w-full">
            {onSelect && (
              <Button
                onClick={() => onSelect()}
                variant="outline"
                className="flex-1 min-h-[44px]"
                aria-label={`Open chat for group ${group.name}`}
                disabled={isLoading}
              >
                <MessageCircle className="h-4 w-4 mr-2" aria-hidden="true" />
                Chat
              </Button>
            )}
            {onMembers && (
              <Button
                onClick={onMembers}
                variant="outline"
                className="min-h-[44px]"
                aria-label={`View and manage members of ${group.name}`}
                title="Manage Members"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            {group.is_owner && onSettings && (
              <Button
                onClick={onSettings}
                variant="outline"
                className="min-h-[44px]"
                aria-label={`Settings for ${group.name}`}
                title="Group Settings"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            {group.is_owner && (
              <Button
                onClick={onDelete}
                variant="destructive"
                className="min-h-[44px]"
                aria-label={`Delete group ${group.name}`}
                title="Delete Group"
                disabled={isLoading}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}

        {/* Action buttons */}
        {renderActionButton()}
      </CardFooter>
    </Card>
  );
};

export default CommunityGroupList;