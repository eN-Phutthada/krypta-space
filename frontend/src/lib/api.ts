import type {
  AddRoomMembersRequest,
  ApiDataResponse,
  ApiErrorResponse,
  BetterAuthSession,
  BetterAuthUser,
  ChangePasswordRequest,
  ChatMessage,
  CreateCategoryRequest,
  CreateChannelRequest,
  CreateInviteRequest,
  CreateRoleRequest,
  CreateRoomRequest,
  CreateServerRequest,
  HealthResponse,
  InvitePreview,
  JoinInviteResponse,
  LoginRequest,
  LoginResponse,
  MessageAttachment,
  MessageReactionPayload,
  MessagesResponse,
  PaginatedResponse,
  ReadReceipt,
  RegisterRequest,
  Room,
  RoomDetail,
  SendMessageRequest,
  Server,
  ServerAuditLogItem,
  ServerBanItem,
  ServerCategory,
  ServerDetail,
  ServerInvite,
  ServerMemberInfo,
  ServerRoleItem,
  SignUpEmailRequest,
  UpdateCategoryRequest,
  UpdateChannelRequest,
  UpdateMemberRolesRequest,
  UpdateRoleRequest,
  UpdateRoomRequest,
  UpdateServerMemberRoleRequest,
  UpdateServerRequest,
  UpdateUserRequest,
  UpdateUserStatusRequest,
  User,
  UserStatus,
  ValidationIssue,
} from '@/types/api';

export const API_BASE_URL =
  typeof window === 'undefined'
    ? process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
    : process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export class ApiError extends Error {
  status: number;
  details?: ValidationIssue[] | string[];
  nextAllowedAt?: string;

  constructor(
    message: string,
    status: number,
    details?: ValidationIssue[] | string[],
    nextAllowedAt?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.nextAllowedAt = nextAllowedAt;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  token?: string | null;
  body?: unknown;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { token, body, headers, ...rest } = options;

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      credentials: rest.credentials ?? 'include',
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('ไม่สามารถเชื่อมต่อ API เซิร์ฟเวอร์ที่ http://localhost:3000 ได้', 0);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const errPayload = payload as ApiErrorResponse | null;
    throw new ApiError(
      errPayload?.error || `Request failed (${response.status})`,
      response.status,
      errPayload?.details,
      errPayload?.next_allowed_at
    );
  }

  return payload as T;
}

// Health (can be called from Server Components or Client Components)
export async function fetchHealth(cacheMode: RequestCache = 'no-store'): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/api/health', { cache: cacheMode });
}

export function normalizeAuthUser(raw: BetterAuthUser): User {
  const userId = raw.user_id || raw.id;
  const username = raw.username || raw.name || raw.email;
  return {
    user_id: userId,
    name: raw.name?.trim() || raw.displayUsername?.trim() || username,
    username,
    displayUsername: raw.displayUsername ?? null,
    username_changed_at: raw.username_changed_at ?? null,
    email: raw.email,
    emailVerified: raw.emailVerified ?? false,
    avatar_url: raw.avatar_url ?? raw.image ?? null,
    created_date: raw.created_date || raw.createdAt || new Date().toISOString(),
    created_by: raw.created_by ?? null,
    updated_date: raw.updated_date || raw.updatedAt || null,
    updated_by: raw.updated_by ?? null,
    status_modification_date: raw.status_modification_date ?? null,
    status_modifier_by: raw.status_modifier_by ?? null,
    status: raw.status ?? 'ACTIVE',
    visible_flags: raw.visible_flags ?? true,
    is_krypta_admin: Boolean(raw.is_krypta_admin),
  };
}

interface BetterAuthPayload {
  token?: string | null;
  user?: BetterAuthUser;
  url?: string;
  redirect?: boolean;
  error?: string;
  message?: string;
  details?: ValidationIssue[] | string[];
}

async function betterAuthRequest(path: string, body: unknown): Promise<LoginResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('ไม่สามารถเชื่อมต่อ API เซิร์ฟเวอร์ที่ http://localhost:3000 ได้', 0);
  }

  let payload: BetterAuthPayload | null = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = (await response.json()) as BetterAuthPayload;
  }

  if (!response.ok) {
    throw new ApiError(
      payload?.error || payload?.message || `Request failed (${response.status})`,
      response.status,
      payload?.details
    );
  }

  const tokenFromHeader = response.headers.get('set-auth-token');
  const accessToken = tokenFromHeader || payload?.token || '';
  if (!payload?.user) {
    throw new ApiError('ไม่พบข้อมูลผู้ใช้จากการยืนยันตัวตน', response.status);
  }

  const normalized = normalizeAuthUser(payload.user);
  let fullUser = normalized;
  try {
    const profileRes = await fetchUserById(accessToken || null, normalized.user_id);
    if (profileRes?.data) {
      fullUser = {
        ...normalized,
        ...profileRes.data,
        avatar_url: profileRes.data.avatar_url ?? normalized.avatar_url,
      };
    }
  } catch {
    // Fall back to normalized auth user if profile lookup fails
  }

  return {
    tokenType: 'Bearer',
    accessToken,
    data: fullUser,
  };
}

// Auth (better-auth)
export async function loginUser(payload: LoginRequest): Promise<LoginResponse> {
  if (payload.email) {
    return betterAuthRequest('/api/auth/sign-in/email', {
      email: payload.email,
      password: payload.password,
    });
  }
  return betterAuthRequest('/api/auth/sign-in/username', {
    username: payload.username ?? '',
    password: payload.password,
  });
}

export async function signUpUser(payload: SignUpEmailRequest): Promise<LoginResponse> {
  return betterAuthRequest('/api/auth/sign-up/email', payload);
}

export async function registerUser(payload: RegisterRequest): Promise<ApiDataResponse<User>> {
  return apiRequest<ApiDataResponse<User>>('/api/users', {
    method: 'POST',
    body: payload,
  });
}

export async function fetchMe(
  token?: string | null
): Promise<(ApiDataResponse<User> & { token?: string }) | null> {
  const sessionRes = await apiRequest<{
    user: BetterAuthUser;
    session: BetterAuthSession;
  } | null>('/api/auth/get-session', { token });

  if (!sessionRes?.user) {
    return null;
  }

  const normalized = normalizeAuthUser(sessionRes.user);
  const effectiveToken = token || sessionRes.session?.token || null;

  try {
    const profileRes = await fetchUserById(effectiveToken, normalized.user_id);
    return {
      data: profileRes.data,
      token: sessionRes.session?.token,
    };
  } catch {
    return {
      data: normalized,
      token: sessionRes.session?.token,
    };
  }
}

export async function signOutUser(token?: string | null): Promise<void> {
  await apiRequest<unknown>('/api/auth/sign-out', {
    method: 'POST',
    token,
    body: {},
  });
}

export async function signInWithGoogle(callbackURL?: string): Promise<void> {
  const targetCallback =
    callbackURL ||
    (typeof window !== 'undefined' ? `${window.location.origin}/chat` : 'http://localhost:3001/chat');

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/sign-in/social`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        provider: 'google',
        callbackURL: targetCallback,
      }),
    });
  } catch {
    throw new ApiError('ไม่สามารถเชื่อมต่อ API เซิร์ฟเวอร์ที่ http://localhost:3000 ได้', 0);
  }

  let payload: BetterAuthPayload | null = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = (await response.json()) as BetterAuthPayload;
  }

  if (!response.ok) {
    throw new ApiError(
      payload?.message || payload?.error || `เข้าสู่ระบบด้วย Google ไม่สำเร็จ (${response.status})`,
      response.status
    );
  }

  if (!payload?.url) {
    throw new ApiError('ไม่ได้รับลิงก์สำหรับเข้าสู่ระบบด้วย Google', 500);
  }

  if (typeof window !== 'undefined') {
    window.location.href = payload.url;
  }
}

// Users
export interface ListUsersParams {
  limit?: number;
  offset?: number;
  includeHidden?: boolean;
  status?: UserStatus;
}

export async function fetchUsers(
  token: string,
  params: ListUsersParams = {}
): Promise<PaginatedResponse<User>> {
  const qs = new URLSearchParams();
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  if (params.includeHidden) qs.set('includeHidden', 'true');
  if (params.status) qs.set('status', params.status);

  const queryString = qs.toString();
  return apiRequest<PaginatedResponse<User>>(
    `/api/users${queryString ? `?${queryString}` : ''}`,
    { token }
  );
}

export async function searchUsers(
  token: string,
  q: string,
  limit = 20,
  offset = 0
): Promise<PaginatedResponse<User>> {
  const qs = new URLSearchParams({ q, limit: String(limit), offset: String(offset) });
  return apiRequest<PaginatedResponse<User>>(`/api/users/search?${qs.toString()}`, { token });
}

export async function fetchUserById(
  token: string | null | undefined,
  userId: string,
  includeHidden = false
): Promise<ApiDataResponse<User>> {
  const qs = includeHidden ? '?includeHidden=true' : '';
  return apiRequest<ApiDataResponse<User>>(`/api/users/${userId}${qs}`, { token });
}

export async function updateUser(
  token: string,
  userId: string,
  payload: UpdateUserRequest
): Promise<ApiDataResponse<User>> {
  return apiRequest<ApiDataResponse<User>>(`/api/users/${userId}`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function updateUserStatus(
  token: string,
  userId: string,
  payload: UpdateUserStatusRequest
): Promise<ApiDataResponse<User>> {
  return apiRequest<ApiDataResponse<User>>(`/api/users/${userId}/status`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function changeUserPassword(
  token: string,
  userId: string,
  payload: ChangePasswordRequest
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/users/${userId}/password`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function deleteUser(
  token: string,
  userId: string,
  hard = false
): Promise<void> {
  return apiRequest<void>(`/api/users/${userId}${hard ? '?hard=true' : ''}`, {
    method: 'DELETE',
    token,
  });
}

export async function restoreUser(
  token: string,
  userId: string
): Promise<ApiDataResponse<User>> {
  return apiRequest<ApiDataResponse<User>>(`/api/users/${userId}/restore`, {
    method: 'PATCH',
    token,
    body: {},
  });
}

export function getAvatarSrc(
  avatarUrl: string | null | undefined,
  cacheKey?: string | null
): string | null {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith('blob:') || avatarUrl.startsWith('data:')) {
    return avatarUrl;
  }
  if (avatarUrl.startsWith('http://') || avatarUrl.startsWith('https://')) {
    return avatarUrl;
  }
  const base = avatarUrl.startsWith('/api/')
    ? `/backend-api/${avatarUrl.slice(5)}`
    : `${API_BASE_URL}${avatarUrl}`;
  if (!cacheKey) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}v=${encodeURIComponent(cacheKey)}`;
}

export async function uploadUserAvatar(
  token: string,
  userId: string,
  file: File
): Promise<ApiDataResponse<User>> {
  const formData = new FormData();
  formData.append('avatar', file);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/users/${userId}/avatar`, {
      method: 'PATCH',
      credentials: 'include',
      headers: token
        ? {
          Authorization: `Bearer ${token}`,
        }
        : undefined,
      body: formData,
    });
  } catch {
    throw new ApiError('ไม่สามารถเชื่อมต่อ API เซิร์ฟเวอร์ที่ http://localhost:3000 ได้', 0);
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const errPayload = payload as ApiErrorResponse | null;
    throw new ApiError(
      errPayload?.error || `อัปโหลดรูปโปรไฟล์ไม่สำเร็จ (${response.status})`,
      response.status,
      errPayload?.details
    );
  }

  return payload as ApiDataResponse<User>;
}

export async function deleteUserAvatar(token: string, userId: string): Promise<void> {
  return apiRequest<void>(`/api/users/${userId}/avatar`, {
    method: 'DELETE',
    token,
  });
}

// Chat
export async function fetchRooms(token: string): Promise<ApiDataResponse<Room[]>> {
  return apiRequest<ApiDataResponse<Room[]>>('/api/chat/rooms', { token });
}

export async function createRoom(
  token: string,
  payload: CreateRoomRequest
): Promise<ApiDataResponse<Room>> {
  return apiRequest<ApiDataResponse<Room>>('/api/chat/rooms', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function fetchRoomDetail(
  token: string,
  roomId: string
): Promise<ApiDataResponse<RoomDetail>> {
  return apiRequest<ApiDataResponse<RoomDetail>>(`/api/chat/rooms/${roomId}`, { token });
}

export async function updateRoomName(
  token: string,
  roomId: string,
  payload: UpdateRoomRequest
): Promise<ApiDataResponse<Room>> {
  return apiRequest<ApiDataResponse<Room>>(`/api/chat/rooms/${roomId}`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function deleteRoom(token: string, roomId: string): Promise<void> {
  return apiRequest<void>(`/api/chat/rooms/${roomId}`, {
    method: 'DELETE',
    token,
  });
}

export async function addRoomMembers(
  token: string,
  roomId: string,
  payload: AddRoomMembersRequest
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/chat/rooms/${roomId}/members`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function removeRoomMember(
  token: string,
  roomId: string,
  userId: string
): Promise<void> {
  return apiRequest<void>(`/api/chat/rooms/${roomId}/members/${userId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchMessages(
  token: string,
  roomId: string,
  limit = 50,
  offset = 0,
  before?: string
): Promise<MessagesResponse> {
  const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (before) qs.set('before', before);
  const res = await apiRequest<MessagesResponse>(
    `/api/chat/rooms/${roomId}/messages?${qs.toString()}`,
    { token }
  );
  return {
    ...res,
    data: res.data.map((m) => ({
      ...m,
      reactions: m.reactions ?? m.message_reactions ?? [],
    })),
  };
}

export async function fetchPresence(
  token: string
): Promise<ApiDataResponse<{ online_user_ids: string[] }>> {
  return apiRequest<ApiDataResponse<{ online_user_ids: string[] }>>('/api/chat/presence', {
    token,
  });
}

export async function markRoomAsRead(
  token: string,
  roomId: string,
  message_id?: string
): Promise<ApiDataResponse<{ room_id: string } & Omit<ReadReceipt, 'user_id'>>> {
  return apiRequest<ApiDataResponse<{ room_id: string } & Omit<ReadReceipt, 'user_id'>>>(
    `/api/chat/rooms/${roomId}/read`,
    {
      method: 'PATCH',
      token,
      body: message_id ? { message_id } : {},
    }
  );
}

export async function sendChatMessage(
  token: string,
  roomId: string,
  payload: SendMessageRequest
): Promise<ApiDataResponse<ChatMessage>> {
  return apiRequest<ApiDataResponse<ChatMessage>>(`/api/chat/rooms/${roomId}/messages`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function editChatMessage(
  token: string,
  messageId: string,
  payload: { content: string }
): Promise<ApiDataResponse<ChatMessage>> {
  return apiRequest<ApiDataResponse<ChatMessage>>(`/api/chat/message/${messageId}`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function deleteChatMessage(token: string, messageId: string): Promise<void> {
  return apiRequest<void>(`/api/chat/message/${messageId}`, {
    method: 'DELETE',
    token,
  });
}

export async function toggleMessageReaction(
  token: string,
  messageId: string,
  emoji: string
): Promise<ApiDataResponse<MessageReactionPayload>> {
  return apiRequest<ApiDataResponse<MessageReactionPayload>>(
    `/api/chat/message/${messageId}/reactions`,
    {
      method: 'POST',
      token,
      body: { emoji },
    }
  );
}

export async function uploadAttachment(
  token: string,
  roomId: string,
  file: File
): Promise<ApiDataResponse<MessageAttachment>> {
  const formData = new FormData();
  formData.append('file', file);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/chat/rooms/${roomId}/attachments`, {
      method: 'POST',
      credentials: 'include',
      headers: token
        ? {
          Authorization: `Bearer ${token}`,
        }
        : undefined,
      body: formData,
    });
  } catch {
    throw new ApiError('ไม่สามารถเชื่อมต่อ API เซิร์ฟเวอร์ที่ http://localhost:3000 ได้', 0);
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const errPayload = payload as ApiErrorResponse | null;
    throw new ApiError(
      errPayload?.error || `อัปโหลดไฟล์ไม่สำเร็จ (${response.status})`,
      response.status,
      errPayload?.details
    );
  }

  return payload as ApiDataResponse<MessageAttachment>;
}

export function getAttachmentUrl(attachmentId: string): string {
  return `${API_BASE_URL}/api/chat/attachments/${attachmentId}`;
}

export async function fetchAttachmentBlob(
  token: string | null | undefined,
  attachmentId: string,
  signal?: AbortSignal
): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(getAttachmentUrl(attachmentId), {
      credentials: 'include',
      headers: token
        ? {
          Authorization: `Bearer ${token}`,
        }
        : undefined,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError('ไม่สามารถดาวน์โหลดไฟล์แนบได้', 0);
  }

  if (!response.ok) {
    let errPayload: ApiErrorResponse | null = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      errPayload = (await response.json()) as ApiErrorResponse;
    }
    throw new ApiError(
      errPayload?.error || `โหลดไฟล์แนบไม่สำเร็จ (${response.status})`,
      response.status,
      errPayload?.details
    );
  }

  return response.blob();
}

// Servers, Channels & Invite Links
export async function fetchServers(token: string): Promise<ApiDataResponse<Server[]>> {
  return apiRequest<ApiDataResponse<Server[]>>('/api/servers', { token });
}

export async function createServer(
  token: string,
  payload: CreateServerRequest
): Promise<ApiDataResponse<Server>> {
  return apiRequest<ApiDataResponse<Server>>('/api/servers', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function fetchServerDetail(
  token: string,
  serverId: string
): Promise<ApiDataResponse<ServerDetail>> {
  return apiRequest<ApiDataResponse<ServerDetail>>(`/api/servers/${serverId}`, { token });
}

export async function updateServerName(
  token: string,
  serverId: string,
  payload: UpdateServerRequest
): Promise<ApiDataResponse<Server>> {
  return apiRequest<ApiDataResponse<Server>>(`/api/servers/${serverId}`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function deleteServer(token: string, serverId: string): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}`, {
    method: 'DELETE',
    token,
  });
}

export async function createChannel(
  token: string,
  serverId: string,
  payload: CreateChannelRequest
): Promise<ApiDataResponse<Room>> {
  return apiRequest<ApiDataResponse<Room>>(`/api/servers/${serverId}/channels`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function updateChannel(
  token: string,
  serverId: string,
  roomId: string,
  payload: UpdateChannelRequest
): Promise<ApiDataResponse<Room>> {
  return apiRequest<ApiDataResponse<Room>>(`/api/servers/${serverId}/channels/${roomId}`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function deleteChannel(
  token: string,
  serverId: string,
  roomId: string
): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}/channels/${roomId}`, {
    method: 'DELETE',
    token,
  });
}

export async function createCategory(
  token: string,
  serverId: string,
  payload: CreateCategoryRequest
): Promise<ApiDataResponse<ServerCategory>> {
  return apiRequest<ApiDataResponse<ServerCategory>>(`/api/servers/${serverId}/categories`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function updateCategory(
  token: string,
  serverId: string,
  categoryId: string,
  payload: UpdateCategoryRequest
): Promise<ApiDataResponse<ServerCategory>> {
  return apiRequest<ApiDataResponse<ServerCategory>>(
    `/api/servers/${serverId}/categories/${categoryId}`,
    {
      method: 'PATCH',
      token,
      body: payload,
    }
  );
}

export async function deleteCategory(
  token: string,
  serverId: string,
  categoryId: string
): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}/categories/${categoryId}`, {
    method: 'DELETE',
    token,
  });
}

export async function createInvite(
  token: string,
  serverId: string,
  payload: CreateInviteRequest = {}
): Promise<ApiDataResponse<ServerInvite>> {
  return apiRequest<ApiDataResponse<ServerInvite>>(`/api/servers/${serverId}/invites`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function fetchInvites(
  token: string,
  serverId: string
): Promise<ApiDataResponse<ServerInvite[]>> {
  return apiRequest<ApiDataResponse<ServerInvite[]>>(`/api/servers/${serverId}/invites`, { token });
}

export async function revokeInvite(
  token: string,
  serverId: string,
  inviteId: string
): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}/invites/${inviteId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchInvitePreview(
  token: string | null | undefined,
  code: string
): Promise<ApiDataResponse<InvitePreview>> {
  return apiRequest<ApiDataResponse<InvitePreview>>(
    `/api/servers/invites/${encodeURIComponent(code.trim())}`,
    { token, cache: 'no-store' }
  );
}

export async function joinByInvite(
  token: string | null | undefined,
  code: string
): Promise<JoinInviteResponse> {
  return apiRequest<JoinInviteResponse>(
    `/api/servers/invites/${encodeURIComponent(code.trim())}/join`,
    {
      method: 'POST',
      token,
      body: {},
    }
  );
}

export async function leaveServer(token: string, serverId: string): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}/members/me`, {
    method: 'DELETE',
    token,
  });
}

export async function kickServerMember(
  token: string,
  serverId: string,
  userId: string
): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}/members/${userId}`, {
    method: 'DELETE',
    token,
  });
}

export async function updateServerMemberRole(
  token: string,
  serverId: string,
  userId: string,
  payload: UpdateServerMemberRoleRequest
): Promise<ApiDataResponse<ServerMemberInfo>> {
  return apiRequest<ApiDataResponse<ServerMemberInfo>>(
    `/api/servers/${serverId}/members/${userId}/role`,
    {
      method: 'PATCH',
      token,
      body: payload,
    }
  );
}

export async function createServerRole(
  token: string,
  serverId: string,
  payload: CreateRoleRequest
): Promise<ApiDataResponse<ServerRoleItem>> {
  return apiRequest<ApiDataResponse<ServerRoleItem>>(`/api/servers/${serverId}/roles`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function updateServerRole(
  token: string,
  serverId: string,
  roleId: string,
  payload: UpdateRoleRequest
): Promise<ApiDataResponse<ServerRoleItem>> {
  return apiRequest<ApiDataResponse<ServerRoleItem>>(
    `/api/servers/${serverId}/roles/${roleId}`,
    {
      method: 'PATCH',
      token,
      body: payload,
    }
  );
}

export async function deleteServerRole(
  token: string,
  serverId: string,
  roleId: string
): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}/roles/${roleId}`, {
    method: 'DELETE',
    token,
  });
}

export async function updateMemberRoles(
  token: string,
  serverId: string,
  userId: string,
  payload: UpdateMemberRolesRequest
): Promise<ApiDataResponse<{ user_id: string; role_ids: string[] }>> {
  return apiRequest<ApiDataResponse<{ user_id: string; role_ids: string[] }>>(
    `/api/servers/${serverId}/members/${userId}/roles`,
    {
      method: 'PUT',
      token,
      body: payload,
    }
  );
}

export async function fetchServerBans(
  token: string,
  serverId: string
): Promise<ApiDataResponse<ServerBanItem[]>> {
  return apiRequest<ApiDataResponse<ServerBanItem[]>>(`/api/servers/${serverId}/bans`, {
    token,
  });
}

export async function banServerMember(
  token: string,
  serverId: string,
  userId: string,
  reason?: string | null
): Promise<ApiDataResponse<ServerBanItem>> {
  return apiRequest<ApiDataResponse<ServerBanItem>>(
    `/api/servers/${serverId}/bans/${userId}`,
    {
      method: 'POST',
      token,
      body: { reason: reason ?? null },
    }
  );
}

export async function unbanServerMember(
  token: string,
  serverId: string,
  userId: string
): Promise<void> {
  return apiRequest<void>(`/api/servers/${serverId}/bans/${userId}`, {
    method: 'DELETE',
    token,
  });
}

export async function timeoutServerMember(
  token: string,
  serverId: string,
  userId: string,
  durationMinutes: number,
  reason?: string | null
): Promise<ApiDataResponse<{ user_id: string; timeout_until: string | null }>> {
  return apiRequest<ApiDataResponse<{ user_id: string; timeout_until: string | null }>>(
    `/api/servers/${serverId}/members/${userId}/timeout`,
    {
      method: 'PATCH',
      token,
      body: { duration_minutes: durationMinutes, reason: reason ?? null },
    }
  );
}

export async function fetchServerAuditLogs(
  token: string,
  serverId: string,
  limit = 50,
  offset = 0
): Promise<PaginatedResponse<ServerAuditLogItem>> {
  return apiRequest<PaginatedResponse<ServerAuditLogItem>>(
    `/api/servers/${serverId}/audit-logs?limit=${limit}&offset=${offset}`,
    { token }
  );
}