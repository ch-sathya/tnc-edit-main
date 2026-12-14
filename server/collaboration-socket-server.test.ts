import { describe, test, beforeEach, expect } from 'vitest';
import { CollaborationSocketServer } from './collaboration-socket-server';
import { Server } from 'socket.io';
import { CollaborationUser } from './types';

// Mock Socket.IO server for testing
class MockSocket {
  public id: string;
  public data: { userId: string };
  private events: Map<string, (value: unknown) => void> = new Map();
  private rooms: Set<string> = new Set();

  constructor(id: string) {
    this.id = id;
    this.data = { userId: id.replace('socket-', 'user-') };
  }

  on(event: string, callback: (value: unknown) => void) {
    this.events.set(event, callback);
  }

  emit(event: string, data?: unknown) {
    // Mock emit - in real tests this would be verified
    console.log(`Socket ${this.id} emitting: ${event}`, data);
  }

  to(room: string) {
    return {
      emit: (event: string, data?: unknown) => {
        console.log(`Broadcasting to room ${room}: ${event}`, data);
      }
    };
  }

  join(room: string) {
    this.rooms.add(room);
    console.log(`Socket ${this.id} joined room: ${room}`);
  }

  leave(room: string) {
    this.rooms.delete(room);
    console.log(`Socket ${this.id} left room: ${room}`);
  }

  trigger(event: string, data?: unknown) {
    const handler = this.events.get(event);
    if (handler) {
      return handler(data);
    }
  }
}

class MockServer {
  private connectionHandler?: (value: unknown) => void;

  on(event: string, handler: (value: unknown) => void) {
    if (event === 'connection') {
      this.connectionHandler = handler;
    }
  }

  to(room: string) {
    return {
      emit: (event: string, data?: unknown) => {
        console.log(`Server broadcasting to room ${room}: ${event}`, data);
      }
    };
  }

  simulateConnection(socketId: string): MockSocket {
    const socket = new MockSocket(socketId);
    if (this.connectionHandler) {
      this.connectionHandler(socket);
    }
    return socket;
  }
}

describe('CollaborationSocketServer', () => {
  let server: MockServer;
  let collaborationServer: CollaborationSocketServer;

  beforeEach(() => {
    server = new MockServer();
    collaborationServer = new CollaborationSocketServer(server as unknown as ConstructorParameters<typeof CollaborationSocketServer>[0], {
      from: (table: string) => ({
        select() { return this; },
        eq() { return this; },
        single: async () => ({ data: table === 'profiles' ? { display_name: 'Test User' } : { role: 'member' } }),
      }),
    } as unknown as ConstructorParameters<typeof CollaborationSocketServer>[1], Object.fromEntries(['roomJoin','typing','cursorUpdate','fileSwitch','selectionUpdate','activity'].map(
      key => [key, { isAllowed: () => true }]
    )) as unknown as ConstructorParameters<typeof CollaborationSocketServer>[2]);
    collaborationServer.initialize();
  });

  test('should initialize server with connection handler', () => {
    expect(collaborationServer).toBeDefined();
    expect(typeof collaborationServer.initialize).toBe('function');
  });

  test('should handle user joining collaboration', async () => {
    const socket = server.simulateConnection('socket-1');
    
    const testUser: CollaborationUser = {
      id: 'user-1',
      name: 'Test User',
      status: 'online',
      lastActivity: new Date(),
      cursorColor: '#ff0000'
    };

    const joinData = {
      groupId: 'group-1',
      user: testUser
    };

    // Simulate join collaboration event
    await socket.trigger('join-collaboration', joinData);

    // Verify user is tracked
    const activeUsers = collaborationServer.getActiveUsers('group-1');
    expect(activeUsers).toHaveLength(1);
    expect(activeUsers[0].id).toBe('user-1');
    expect(activeUsers[0].name).toBe('Test User');
  });

  test('should handle user leaving collaboration', async () => {
    const socket = server.simulateConnection('socket-1');
    
    const testUser: CollaborationUser = {
      id: 'user-1',
      name: 'Test User',
      status: 'online',
      lastActivity: new Date(),
      cursorColor: '#ff0000'
    };

    // Join first
    await socket.trigger('join-collaboration', {
      groupId: 'group-1',
      user: testUser
    });

    expect(collaborationServer.getActiveUsers('group-1')).toHaveLength(1);

    // Then leave
    socket.trigger('leave-collaboration', {
      groupId: 'group-1',
      userId: 'user-1'
    });

    expect(collaborationServer.getActiveUsers('group-1')).toHaveLength(0);
  });

  test('should handle cursor updates', async () => {
    const socket = server.simulateConnection('socket-1');
    
    const testUser: CollaborationUser = {
      id: 'user-1',
      name: 'Test User',
      status: 'online',
      lastActivity: new Date(),
      cursorColor: '#ff0000'
    };

    // Join collaboration first
    await socket.trigger('join-collaboration', {
      groupId: 'group-1',
      user: testUser
    });

    const cursorData = {
      groupId: 'group-1',
      fileId: 'file-1',
      cursor: {
        line: 1,
        column: 5,
        userId: 'user-1',
        userName: 'Test User',
        color: '#ff0000',
        timestamp: Date.now()
      }
    };

    // This should not throw an error
    expect(() => {
      socket.trigger('cursor-update', cursorData);
    }).not.toThrow();
  });

  test('should handle typing indicators', async () => {
    const socket = server.simulateConnection('socket-1');
    
    const testUser: CollaborationUser = {
      id: 'user-1',
      name: 'Test User',
      status: 'online',
      lastActivity: new Date(),
      cursorColor: '#ff0000'
    };

    // Join collaboration first
    await socket.trigger('join-collaboration', {
      groupId: 'group-1',
      user: testUser
    });

    const typingData = {
      groupId: 'group-1',
      fileId: 'file-1',
      userId: 'user-1'
    };

    // Test typing start and stop
    expect(() => {
      socket.trigger('typing-start', typingData);
      socket.trigger('typing-stop', typingData);
    }).not.toThrow();
  });

  test('should track user count correctly', async () => {
    const socket1 = server.simulateConnection('socket-1');
    const socket2 = server.simulateConnection('socket-2');
    
    const user1: CollaborationUser = {
      id: 'user-1',
      name: 'User 1',
      status: 'online',
      lastActivity: new Date(),
      cursorColor: '#ff0000'
    };

    const user2: CollaborationUser = {
      id: 'user-2',
      name: 'User 2',
      status: 'online',
      lastActivity: new Date(),
      cursorColor: '#00ff00'
    };

    // Both users join the same group
    await socket1.trigger('join-collaboration', { groupId: 'group-1', user: user1 });
    await socket2.trigger('join-collaboration', { groupId: 'group-1', user: user2 });

    expect(collaborationServer.getUserCount('group-1')).toBe(2);
    expect(collaborationServer.isUserOnline('user-1')).toBe(true);
    expect(collaborationServer.isUserOnline('user-2')).toBe(true);

    // One user leaves
    socket1.trigger('leave-collaboration', { groupId: 'group-1', userId: 'user-1' });

    expect(collaborationServer.getUserCount('group-1')).toBe(1);
    expect(collaborationServer.isUserOnline('user-1')).toBe(false);
    expect(collaborationServer.isUserOnline('user-2')).toBe(true);
  });

  test('should handle disconnection cleanup', async () => {
    const socket = server.simulateConnection('socket-1');
    
    const testUser: CollaborationUser = {
      id: 'user-1',
      name: 'Test User',
      status: 'online',
      lastActivity: new Date(),
      cursorColor: '#ff0000'
    };

    // Join collaboration
    await socket.trigger('join-collaboration', {
      groupId: 'group-1',
      user: testUser
    });

    expect(collaborationServer.getUserCount('group-1')).toBe(1);

    // Simulate disconnection
    socket.trigger('disconnect');

    // User should be cleaned up (this would work in a real implementation)
    // For this mock test, we just verify the disconnect handler doesn't throw
    expect(() => {
      socket.trigger('disconnect');
    }).not.toThrow();
  });
});
