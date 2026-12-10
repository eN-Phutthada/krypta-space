import { fromNodeHeaders } from 'better-auth/node';
import { STATUS_FLAG } from '../constants/status.js';
import { auth } from '../lib/auth.js';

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
