export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function getCalendarDayKey(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return 'invalid';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateSeparator(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((todayStart.getTime() - targetStart.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'วันนี้';
  if (diffDays === 1) return 'เมื่อวาน';

  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatShortId(uuid: string): string {
  if (!uuid || uuid.length < 13) return uuid;
  return `${uuid.slice(0, 8)}…${uuid.slice(-4)}`;
}

export function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function formatErrorDetails(details?: unknown): string[] {
  if (!Array.isArray(details)) return [];
  return details.map((item) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object' && 'message' in item) {
      const path = 'path' in item && item.path ? `${String(item.path)}: ` : '';
      return `${path}${String(item.message)}`;
    }
    return String(item);
  });
}

const DISCORD_AVATAR_COLORS = [
  '#5865F2', // Blurple
  '#23A55A', // Green
  '#F0B232', // Gold
  '#DA373C', // Red
  '#EB459E', // Fuchsia
  '#1ABC9C', // Teal
  '#9B59B6', // Purple
  '#E67E22', // Orange
];

export function getAvatarColor(seed: string): string {
  if (!seed) return DISCORD_AVATAR_COLORS[0];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return DISCORD_AVATAR_COLORS[hash % DISCORD_AVATAR_COLORS.length];
}

export function formatMessageTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((todayStart.getTime() - targetStart.getTime()) / (1000 * 60 * 60 * 24));
  const timeStr = formatTime(value);

  if (diffDays === 0) return `วันนี้ เวลา ${timeStr}`;
  if (diffDays === 1) return `เมื่อวาน เวลา ${timeStr}`;

  const dateStr = new Intl.DateTimeFormat('th-TH', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
  return `${dateStr} ${timeStr}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const USERNAME_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9._]{1,62}[a-zA-Z0-9])$/;

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'root',
  'system',
  'support',
  'moderator',
  'mod',
  'staff',
  'api',
  'auth',
  'chat',
  'users',
  'null',
  'undefined',
  'me',
]);

const USERNAME_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export function validateUsername(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 3 || trimmed.length > 64) {
    return 'ชื่อผู้ใช้ต้องมีความยาว 3–64 ตัวอักษร';
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'ใช้ได้เฉพาะ a-z, A-Z, 0-9, . และ _ โดยต้องขึ้นต้นและลงท้ายด้วยตัวอักษรหรือตัวเลข';
  }
  if (RESERVED_USERNAMES.has(trimmed.toLowerCase())) {
    return `ไม่สามารถใช้ชื่อ "${trimmed}" เนื่องจากเป็นชื่อสงวนของระบบ`;
  }
  return null;
}

export function getUsernameCooldownInfo(usernameChangedAt: string | null | undefined): {
  isOnCooldown: boolean;
  nextAllowedAt: Date | null;
} {
  if (!usernameChangedAt) {
    return { isOnCooldown: false, nextAllowedAt: null };
  }
  const changedTime = new Date(usernameChangedAt).getTime();
  if (Number.isNaN(changedTime)) {
    return { isOnCooldown: false, nextAllowedAt: null };
  }
  const nextAllowedTime = changedTime + USERNAME_COOLDOWN_MS;
  const isOnCooldown = Date.now() < nextAllowedTime;
  return {
    isOnCooldown,
    nextAllowedAt: isOnCooldown ? new Date(nextAllowedTime) : null,
  };
}

export function getUserDisplayName(user: {
  name?: string | null;
  displayUsername?: string | null;
  username: string;
}): string {
  return user.name?.trim() || user.displayUsername?.trim() || user.username;
}
