export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'DELETED';

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ApiErrorResponse {
  error: string;
  details?: ValidationIssue[] | string[];
  next_allowed_at?: string;
}

export interface ApiDataResponse<T> {
  data: T;
}

export interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
  has_more?: boolean;
  next_cursor?: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface PgExtension {
  extname: string;
  extversion: string;
}

export interface PgSamples {
  pg_uuid_v7: string;
  pgcrypto_sha256: string;
}

export interface HealthResponse {
  status: string;
  database: string;
  schemas: string[];
  extensions: PgExtension[];
  pgSamples: PgSamples;
}

export interface User {
  user_id: string;
  name: string;
  username: string;
  displayUsername: string | null;
  username_changed_at: string | null;
  email: string;
  emailVerified: boolean;
  avatar_url: string | null;
  created_date: string;
  created_by: string | null;
  updated_date: string | null;
  updated_by: string | null;
  status_modification_date: string | null;
  status_modifier_by: string | null;
  status: UserStatus;
  visible_flags: boolean;
  is_krypta_admin?: boolean;
}

export interface LoginRequest {
  email?: string;
  username?: string;
  password: string;
}

export interface BetterAuthUser {
  id: string;
  user_id?: string;
  name?: string;
  username?: string;
  displayUsername?: string | null;
  username_changed_at?: string | null;
  email: string;
  emailVerified?: boolean;
  image?: string | null;
  avatar_url?: string | null;
  createdAt?: string;
  updatedAt?: string | null;
  created_date?: string;
  created_by?: string | null;
  updated_date?: string | null;
  updated_by?: string | null;
  status_modification_date?: string | null;
  status_modifier_by?: string | null;
  status?: UserStatus;
  visible_flags?: boolean;
  is_krypta_admin?: boolean;
}

export interface BetterAuthSession {
  id: string;
  userId: string;
  token?: string;
  expiresAt: string;
}

export interface LoginResponse {
  tokenType: 'Bearer';
  accessToken: string;
  expiresIn?: string;
  data: User;
}

export interface SignUpEmailRequest {
  name: string;
  email: string;
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
}

export interface UpdateUserRequest {
  name?: string;
  username?: string;
  email?: string;
  password?: string;
  status?: UserStatus;
  visible_flags?: boolean;
  is_krypta_admin?: boolean;
}

export interface UpdateUserStatusRequest {
  status: Exclude<UserStatus, 'DELETED'>;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export type ServerRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type ChannelType = 'TEXT' | 'VOICE';
export type PermissionKey =
  | 'ADMINISTRATOR'
  | 'MANAGE_SERVER'
  | 'MANAGE_ROLES'
  | 'MANAGE_CHANNELS'
  | 'MANAGE_MESSAGES'
  | 'KICK_MEMBERS'
  | 'BAN_MEMBERS'
  | 'MODERATE_MEMBERS'
  | 'VIEW_AUDIT_LOG'
  | 'CREATE_INVITES'
  | 'MANAGE_INVITES'
  | 'SEND_MESSAGES';

export interface ServerRoleItem {
  role_id: string;
  server_id: string;
  name: string;
  color: string | null;
  position: number;
  permissions: PermissionKey[];
  is_default: boolean;
  created_date: string;
  visible_flags: boolean;
}

export interface Room {
  room_id: string;
  name: string | null;
  is_group: boolean;
  server_id?: string | null;
  category_id?: string | null;
  channel_type?: ChannelType;
  position?: number;
  created_date: string;
  created_by: string | null;
  updated_date: string | null;
  updated_by: string | null;
  status: UserStatus;
  visible_flags: boolean;
  my_role?: 'OWNER' | 'MEMBER';
  last_read_message_id?: string | null;
  unread_count?: number;
}

export interface ReadReceipt {
  user_id: string;
  last_read_message_id: string | null;
  last_read_at: string | null;
}

export interface MessagesResponse extends PaginatedResponse<ChatMessage> {
  read_receipts?: ReadReceipt[];
}

export interface RoomMemberInfo {
  member_id: string;
  user_id: string;
  role: 'OWNER' | 'MEMBER';
  joined_date: string;
  online?: boolean;
  user: User | null;
}

export interface RoomDetail extends Room {
  my_role: 'OWNER' | 'MEMBER';
  members: RoomMemberInfo[];
}

export interface CreateRoomRequest {
  name?: string;
  is_group: boolean;
  member_ids: string[];
}

export interface UpdateRoomRequest {
  name: string;
}

export interface AddRoomMembersRequest {
  member_ids: string[];
}

export interface MessageAttachment {
  attachment_id: string;
  message_id: string | null;
  room_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  created_date: string;
}

export interface MessageReaction {
  emoji: string;
  user_id: string;
}

export interface MessageReactionPayload {
  message_id: string;
  room_id: string;
  action: 'added' | 'removed';
  user_id: string;
  emoji: string;
  reactions: MessageReaction[];
}

export interface ChatMessage {
  message_id: string;
  room_id: string;
  sender_id: string;
  reply_to_message_id: string | null;
  replyTo?: ChatMessage | null;
  attachments?: MessageAttachment[];
  reactions?: MessageReaction[];
  message_reactions?: MessageReaction[];
  content: string | null;
  created_date: string;
  updated_date: string | null;
  status: UserStatus;
  visible_flags: boolean;
  is_krypta_admin?: boolean;
}

export interface SendMessageRequest {
  content?: string;
  reply_to_message_id?: string;
  attachment_ids?: string[];
}

export interface Server {
  server_id: string;
  name: string;
  owner_id: string;
  created_date: string;
  created_by: string | null;
  updated_date: string | null;
  updated_by: string | null;
  status: UserStatus;
  visible_flags: boolean;
  my_role?: ServerRole;
  channels?: Room[];
}

export interface ServerMemberInfo {
  server_member_id: string;
  user_id: string;
  role: ServerRole;
  role_ids?: string[];
  timeout_until?: string | null;
  joined_date: string;
  user: User | null;
}

export interface ServerCategory {
  category_id: string;
  server_id: string;
  name: string;
  position: number;
  created_date: string;
  visible_flags: boolean;
}

export interface ServerDetail extends Server {
  my_role: ServerRole;
  my_timeout_until?: string | null;
  my_permissions?: PermissionKey[];
  roles?: ServerRoleItem[];
  categories?: ServerCategory[];
  channels: Room[];
  members: ServerMemberInfo[];
}

export interface ServerInvite {
  invite_id: string;
  server_id: string;
  code: string;
  created_by: string;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  created_date: string;
  visible_flags: boolean;
}

export interface InvitePreview {
  code: string;
  expires_at: string | null;
  max_uses: number | null;
  uses_count: number;
  server: {
    server_id: string;
    name: string;
    created_date: string;
    member_count: number;
  };
}

export interface CreateServerRequest {
  name: string;
}

export interface UpdateServerRequest {
  name: string;
}

export interface CreateChannelRequest {
  name: string;
  channel_type?: ChannelType;
  category_id?: string | null;
}

export interface UpdateChannelRequest {
  name?: string;
  position?: number;
  category_id?: string | null;
}

export interface CreateCategoryRequest {
  name: string;
}

export interface UpdateCategoryRequest {
  name?: string;
  position?: number;
}

export interface CreateInviteRequest {
  max_uses?: number | null;
  expires_in_hours?: number | null;
}

export interface UpdateServerMemberRoleRequest {
  role: Exclude<ServerRole, 'OWNER'>;
}

export interface CreateRoleRequest {
  name: string;
  color?: string | null;
  permissions: PermissionKey[];
}

export interface UpdateRoleRequest {
  name?: string;
  color?: string | null;
  position?: number;
  permissions?: PermissionKey[];
}

export interface UpdateMemberRolesRequest {
  role_ids: string[];
}

export interface ServerBanItem {
  ban_id: string;
  server_id: string;
  user_id: string;
  banned_by: string;
  reason: string | null;
  created_date: string;
  user: User | null;
  banned_by_user: User | null;
}

export interface ServerAuditLogItem {
  log_id: string;
  server_id: string;
  actor_id: string;
  action: string;
  target_id: string | null;
  target_type: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  created_date: string;
  actor: User | null;
  target_user: User | null;
}

export interface JoinInviteResponse {
  data: Server;
  already_member?: boolean;
  joined?: boolean;
}
