import { describe, it, expect, vi, beforeEach } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import {
  fetchCommunityGroups,
  fetchCommunityGroup,
  createCommunityGroup,
  updateCommunityGroup,
  deleteCommunityGroup,
  joinCommunityGroup,
  leaveCommunityGroup
} from '../communityGroups';

// Mock the supabase client
vi.mock('@/lib/profileUtils', () => ({ ensureUserProfile: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

const mockSupabase = vi.mocked(supabase, { deep: true, partial: true });

describe('Community Groups Data Access Layer', () => {
  beforeEach(() => {
    mockSupabase.from.mockReset();
  });

  describe('fetchCommunityGroups', () => {
    it('should fetch community groups successfully', async () => {
      const mockGroups = [
        {
          id: '1',
          name: 'Test Group',
          description: 'Test Description',
          created_by: 'user1',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
          group_memberships: [{ count: 5 }]
        }
      ];

      const mockMemberships = [{ group_id: '1' }];

      // Mock the groups query
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: mockGroups, error: null })
      });

      // Mock the membership query
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ count: 1, error: null })
      });
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(), match: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: mockMemberships[0], error: null })
      });

      const result = await fetchCommunityGroups('user1');

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: '1',
        name: 'Test Group',
        member_count: 1,
        is_member: true,
        is_owner: true
      });
    });

    it('should handle fetch error', async () => {
      const mockError = { message: 'Database error', code: 'DB_ERROR' };

      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: null, error: mockError })
      });

      await expect(fetchCommunityGroups('user1')).rejects.toThrow('Failed to fetch community groups');
    });

    it('should return empty array when no groups exist', async () => {
      // Mock the groups query
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: [], error: null })
      });

      // Mock the membership query (won't be called but need to be ready)
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ data: [], error: null })
      });

      const result = await fetchCommunityGroups('user1');
      expect(result).toEqual([]);
    });
  });

  describe('fetchCommunityGroup', () => {
    it('should fetch a single community group successfully', async () => {
      const mockGroup = {
        id: '1',
        name: 'Test Group',
        description: 'Test Description',
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        group_memberships: [{ count: 5 }]
      };

      const mockMembership = { id: 'membership1' };

      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockGroup, error: null })
      }).mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        match: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockMembership, error: null })
      });

      const result = await fetchCommunityGroup('1', 'user1');

      expect(result).toMatchObject({
        id: '1',
        name: 'Test Group',
        member_count: 1,
        is_member: true,
        is_owner: true
      });
    });

    it('should return null when group not found', async () => {
      const mockError = { code: 'PGRST116' };

      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: mockError })
      });

      const result = await fetchCommunityGroup('nonexistent', 'user1');
      expect(result).toBeNull();
    });
  });

  describe('createCommunityGroup', () => {
    it('should create a community group successfully', async () => {
      const mockGroup = {
        id: '1',
        name: 'New Group',
        description: 'New Description',
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      };

      mockSupabase.from.mockReturnValueOnce({
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockGroup, error: null })
      }).mockReturnValueOnce({
        insert: vi.fn().mockResolvedValue({ error: null })
      });

      const result = await createCommunityGroup(
        { name: 'New Group', description: 'New Description' },
        'user1'
      );

      expect(result).toMatchObject({
        id: '1',
        name: 'New Group',
        member_count: 1,
        is_member: true,
        is_owner: true
      });
    });

    it('should handle duplicate group name error', async () => {
      const mockError = { code: '23505', message: 'Unique constraint violation' };

      mockSupabase.from.mockReturnValue({
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: mockError })
      });

      await expect(createCommunityGroup(
        { name: 'Duplicate Group', description: 'Description' },
        'user1'
      )).rejects.toThrow('A group with this name already exists');
    });

    it('reports a failed create including a failed membership trigger', async () => {
      mockSupabase.from.mockReturnValueOnce({
        insert: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: { message: 'trigger failed' } })
      });
      await expect(createCommunityGroup({ name: 'New Group', description: 'New group' }, 'user1'))
        .rejects.toThrow('Failed to create community group');
    });
  });

  describe('updateCommunityGroup', () => {
    it('should update a community group successfully', async () => {
      const mockExistingGroup = { created_by: 'user1' };
      const mockUpdatedGroup = {
        id: '1',
        name: 'Updated Group',
        description: 'Updated Description',
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T01:00:00Z'
      };

      // Mock ownership verification
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockExistingGroup, error: null })
      });

      // Mock update operation
      mockSupabase.from.mockReturnValueOnce({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockUpdatedGroup, error: null })
      });

      // Mock fetchCommunityGroup call at the end
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockUpdatedGroup, error: null })
      });

      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        match: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { id: 'membership1' }, error: null })
      });

      const result = await updateCommunityGroup(
        '1',
        { name: 'Updated Group', description: 'Updated Description' },
        'user1'
      );

      expect(result.name).toBe('Updated Group');
      expect(result.description).toBe('Updated Description');
    });

    it('should reject update from non-owner', async () => {
      const mockExistingGroup = { created_by: 'user1' };

      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockExistingGroup, error: null })
      });

      await expect(updateCommunityGroup(
        '1',
        { name: 'Updated Group' },
        'user2'
      )).rejects.toThrow('You do not have permission to update this group');
    });
  });

  describe('deleteCommunityGroup', () => {
    it('should delete a community group successfully', async () => {
      const mockExistingGroup = { created_by: 'user1' };

      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockExistingGroup, error: null })
      }).mockReturnValueOnce({
        delete: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ error: null })
      });

      await expect(deleteCommunityGroup('1', 'user1')).resolves.not.toThrow();
    });

    it('should reject delete from non-owner', async () => {
      const mockExistingGroup = { created_by: 'user1' };

      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockExistingGroup, error: null })
      });

      await expect(deleteCommunityGroup('1', 'user2')).rejects.toThrow(
        'You do not have permission to delete this group'
      );
    });
  });

  describe('joinCommunityGroup', () => {
    it('should join a community group successfully', async () => {
      mockSupabase.from.mockReturnValueOnce({
        select: vi.fn().mockReturnThis(),
        match: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: null })
      }).mockReturnValueOnce({
        insert: vi.fn().mockResolvedValue({ error: null })
      });

      await expect(joinCommunityGroup('1', 'user1')).resolves.not.toThrow();
    });

    it('should reject joining if already a member', async () => {
      const mockMembership = { id: 'membership1' };

      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        match: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: mockMembership, error: null })
      });

      await expect(joinCommunityGroup('1', 'user1')).rejects.toThrow(
        'You are already a member of this group'
      );
    });
  });

  describe('leaveCommunityGroup', () => {
    function mockLeave(owner: string, count: number, member = true) {
      const deletion = vi.fn().mockReturnThis();
      const chain = {
        select: vi.fn().mockReturnThis(), match: vi.fn().mockReturnThis(),
        maybeSingle: async () => ({ data: member ? { id: 'membership' } : null }),
        eq: vi.fn().mockReturnThis(), single: async () => ({ data: owner ? { created_by: owner } : null }),
        count, delete: deletion,
      };
      mockSupabase.from.mockReturnValue(chain);
      mockSupabase.rpc.mockReset().mockResolvedValue({ data: 'user2' });
      return chain;
    }

    it('removes only the membership of a non-owner', async () => {
      const query = mockLeave('user2', 2);
      await leaveCommunityGroup('1', 'user1');
      expect(mockSupabase.from).toHaveBeenLastCalledWith('group_memberships');
      expect(query.delete).toHaveBeenCalledOnce();
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });
    it('transfers ownership before leaving other members', async () => {
      const query = mockLeave('user1', 2);
      await leaveCommunityGroup('1', 'user1');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('transfer_group_ownership_on_leave', {
        p_group_id: '1', p_current_owner: 'user1'
      });
      expect(mockSupabase.rpc.mock.invocationCallOrder[0]).toBeLessThan(query.delete.mock.invocationCallOrder[0]);
      expect(mockSupabase.from).toHaveBeenLastCalledWith('group_memberships');
    });
    it('deletes the empty group when its last owner leaves', async () => {
      const query = mockLeave('user1', 1);
      await leaveCommunityGroup('1', 'user1');
      expect(mockSupabase.from).toHaveBeenLastCalledWith('community_groups');
      expect(query.delete).toHaveBeenCalledOnce();
    });
    it('rejects a non-member', async () => {
      mockLeave('user2', 1, false);
      await expect(leaveCommunityGroup('1', 'user1')).rejects.toThrow('You are not a member');
    });
    it('reports a missing group', async () => {
      mockLeave('', 0);
      await expect(leaveCommunityGroup('1', 'user1')).rejects.toThrow('Group not found');
    });
  });
});
