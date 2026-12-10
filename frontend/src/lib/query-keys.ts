import type { ListUsersParams } from '@/lib/api';

export const queryKeys = {
  health: ['health'] as const,
  me: (token: string | null) => ['auth', 'me', token] as const,
  users: (params: ListUsersParams) => ['users', 'list', params] as const,
  usersSearch: (q: string) => ['users', 'search', q] as const,
  rooms: ['chat', 'rooms'] as const,
  roomDetail: (roomId: string) => ['chat', 'room', roomId] as const,
  messages: (roomId: string) => ['chat', 'messages', roomId] as const,
  presence: ['chat', 'presence'] as const,
  servers: ['servers', 'list'] as const,
  serverDetail: (serverId: string) => ['servers', 'detail', serverId] as const,
  serverInvites: (serverId: string) => ['servers', 'invites', serverId] as const,
  serverBans: (serverId: string) => ['servers', 'bans', serverId] as const,
  serverAuditLogs: (serverId: string) => ['servers', 'audit-logs', serverId] as const,
  invitePreview: (code: string) => ['servers', 'invite-preview', code] as const,
  userDetail: (userId: string, includeHidden = false) => ['users', 'detail', userId, includeHidden] as const,
};
