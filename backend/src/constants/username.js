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

export const USERNAME_CHANGE_COOLDOWN_DAYS = Number(
  process.env.USERNAME_CHANGE_COOLDOWN_DAYS || 7
);
