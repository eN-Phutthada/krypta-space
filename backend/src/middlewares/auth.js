import { fromNodeHeaders } from 'better-auth/node';
import { STATUS_FLAG } from '../constants/status.js';
import { auth } from '../lib/auth.js';

function parseCsvEnv(value) {
  if (!value) return new Set();
  return new Set(
    value
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isKryptaAdminUser(user) {
  if (!user) return false;
  if (user.is_krypta_admin === true) return true;

  const adminUsernames = parseCsvEnv(process.env.KRYPTA_ADMIN_USERNAMES);
  const adminEmails = parseCsvEnv(process.env.KRYPTA_ADMIN_EMAILS);
  const username = typeof user.username === 'string' ? user.username.toLowerCase() : '';
  const email = typeof user.email === 'string' ? user.email.toLowerCase() : '';

  return (username && adminUsernames.has(username)) || (email && adminEmails.has(email));
}

export function requireKryptaAdmin(req, res, next) {
  if (!isKryptaAdminUser(req.auth?.user)) {
    return res.status(403).json({
      error: 'Forbidden: Krypta admin account required',
    });
  }
  return next();
}

export async function requireAuth(req, res, next) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (
      !session ||
      session.user.visible_flags === false ||
      (session.user.status ?? STATUS_FLAG.ACTIVE) !== STATUS_FLAG.ACTIVE
    ) {
      return res.status(401).json({
        error: 'Unauthorized',
      });
    }

    req.auth = {
      userId: session.user.id,
      user: session.user,
      session: session.session,
    };

    return next();
  } catch {
    return res.status(401).json({
      error: 'Unauthorized',
    });
  }
}
