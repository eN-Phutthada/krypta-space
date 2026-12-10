import fs from 'node:fs/promises';
import path from 'node:path';
import { Op } from 'sequelize';
import { fromNodeHeaders } from 'better-auth/node';
import { User } from '../models/index.js';
import { USER_SAFE_ATTRIBUTES } from '../models/user.model.js';
import { isKryptaAdminUser } from '../middlewares/auth.js';
import { STATUS_FLAG } from '../constants/status.js';
import { USERNAME_CHANGE_COOLDOWN_DAYS } from '../constants/username.js';
import { auth } from '../lib/auth.js';
import { AVATAR_UPLOAD_DIR } from '../middlewares/upload.js';

function extractLocalAvatarFilename(imageUrl) {
  if (typeof imageUrl !== 'string' || !imageUrl.startsWith('/api/users/')) {
    return null;
  }
  const idx = imageUrl.indexOf('?file=');
  if (idx === -1) return null;
  const raw = decodeURIComponent(imageUrl.slice(idx + 6).split('&')[0] || '');
  const safe = path.basename(raw);
  return safe || null;
}

export async function createUser(req, res, next) {
  try {
    const { name, username, email, password, created_by, status, visible_flags } = req.validated.body;
    const normalizedUsername = username.toLowerCase();

    const existing = await User.findOne({
      attributes: ['user_id'],
      where: {
        [Op.or]: [{ email }, { username: normalizedUsername }],
      },
    });
    if (existing) {
      return res.status(409).json({ error: 'username or email already exists' });
    }

    const result = await auth.api.signUpEmail({
      body: {
        name: name ?? username,
        email,
        username,
        password,
      },
    });

    const user = await User.findByPk(result.user.id);
    if (created_by !== undefined || status !== undefined || visible_flags !== undefined) {
      await user.update({
        ...(created_by !== undefined ? { created_by } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(visible_flags !== undefined ? { visible_flags } : {}),
      });
    }

    const safeUser = await User.findByPk(result.user.id, { attributes: USER_SAFE_ATTRIBUTES });
    return res.status(201).json({ data: safeUser.toSafeJSON() });
  } catch (error) {
    if (error?.statusCode === 422 || error?.status === 422) {
      return res.status(409).json({ error: error.message || 'User already exists' });
    }
    return next(error);
  }
}

export async function listUsers(req, res, next) {
  try {
    const { limit, offset, includeHidden, status } = req.validated.query;
    const isAdmin = isKryptaAdminUser(req.auth?.user);

    const where = {};
    if (!includeHidden || !isAdmin) {
      where.visible_flags = true;
    }
    if (status) {
      where.status = status;
    }

    const { rows, count } = await User.findAndCountAll({
      attributes: USER_SAFE_ATTRIBUTES,
      where,
      limit,
      offset,
      order: [['user_id', 'DESC']],
    });

    return res.json({
      data: rows.map((u) => u.toSafeJSON()),
      meta: { total: count, limit, offset },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getUserById(req, res, next) {
  try {
    const { id } = req.validated.params;
    const { includeHidden } = req.validated.query;
    const isAdmin = isKryptaAdminUser(req.auth?.user);

    const user = await User.findOne({
      attributes: USER_SAFE_ATTRIBUTES,
      where: includeHidden && isAdmin ? { user_id: id } : { user_id: id, visible_flags: true },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const safe = user.toSafeJSON();
    return res.json({
      data: {
        ...safe,
        is_krypta_admin: isKryptaAdminUser(safe),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateUser(req, res, next) {
  try {
    const { id } = req.validated.params;
    if (req.auth?.userId !== id && !isKryptaAdminUser(req.auth?.user)) {
      return res.status(403).json({ error: 'You can only update your own profile' });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const {
      name,
      username,
      email,
      updated_by,
      status,
      status_modifier_by,
      visible_flags,
    } = req.validated.body;
    const updates = {};

    if (name !== undefined) {
      updates.name = name;
    }

    if (username !== undefined) {
      const normalizedUsername = username.toLowerCase();
      const isChangingHandle = normalizedUsername !== (user.username ?? '').toLowerCase();

      if (isChangingHandle) {
        if (user.username_changed_at && USERNAME_CHANGE_COOLDOWN_DAYS > 0) {
          const cooldownMs = USERNAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
          const nextAllowedAt = new Date(new Date(user.username_changed_at).getTime() + cooldownMs);
          if (Date.now() < nextAllowedAt.getTime()) {
            return res.status(429).json({
              error: `username can only be changed once every ${USERNAME_CHANGE_COOLDOWN_DAYS} days`,
              next_allowed_at: nextAllowedAt.toISOString(),
            });
          }
        }

        const duplicate = await User.findOne({
          attributes: ['user_id'],
          where: {
            username: normalizedUsername,
            user_id: { [Op.ne]: id },
          },
        });
        if (duplicate) {
          return res.status(409).json({ error: 'username already exists' });
        }

        updates.username = normalizedUsername;
        updates.username_changed_at = new Date();
      }

      if (username !== user.displayUsername) {
        updates.displayUsername = username;
      }
    }

    if (email !== undefined) {
      updates.email = email;
    }

    if (status !== undefined && status !== user.status) {
      updates.status = status;
      updates.status_modification_date = new Date();
      updates.status_modifier_by = status_modifier_by ?? req.auth?.userId ?? null;
    }

    if (visible_flags !== undefined) {
      updates.visible_flags = visible_flags;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No changes detected for update' });
    }

    const actorId = updated_by ?? req.auth?.userId;
    if (actorId !== undefined) {
      updates.updated_by = actorId;
    }
    updates.updated_date = new Date();

    await user.update(updates);
    const updatedUser = await User.findByPk(id, { attributes: USER_SAFE_ATTRIBUTES });
    return res.json({ data: updatedUser.toSafeJSON() });
  } catch (error) {
    return next(error);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const { id } = req.validated.params;
    const { hard } = req.validated.query;

    if (hard) {
      const deletedCount = await User.destroy({ where: { user_id: id } });
      if (deletedCount === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.status(204).send();
    }

    const user = await User.findOne({ where: { user_id: id, visible_flags: true } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const deletedBy =
      req.validated.body.deleted_by ??
      req.validated.body.status_modifier_by ??
      req.auth?.userId ??
      null;
    const now = new Date();

    await user.update({
      status: STATUS_FLAG.DELETED,
      visible_flags: false,
      status_modification_date: now,
      status_modifier_by: deletedBy,
      updated_date: now,
      updated_by: deletedBy,
    });

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

export async function restoreUser(req, res, next) {
  try {
    const { id } = req.validated.params;
    const restoredBy = req.validated.body.restored_by ?? req.auth?.userId ?? null;

    const user = await User.findOne({
      where: {
        user_id: id,
        visible_flags: false,
        status: STATUS_FLAG.DELETED,
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'Deleted User not found' });
    }

    const now = new Date();
    await user.update({
      status: STATUS_FLAG.ACTIVE,
      visible_flags: true,
      status_modification_date: now,
      status_modifier_by: restoredBy,
      updated_date: now,
      updated_by: restoredBy,
    });

    const restored = await User.findByPk(id, { attributes: USER_SAFE_ATTRIBUTES });
    return res.json({ data: restored.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function updateUserStatus(req, res, next) {
  try {
    const { id } = req.validated.params;
    const { status, status_modifier_by } = req.validated.body;

    const user = await User.findOne({
      where: {
        user_id: id,
        visible_flags: true,
      },
    });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.status === status) {
      return res.status(400).json({ error: `User is already ${STATUS_FLAG[status]}` });
    }

    const modifierId = status_modifier_by ?? req.auth?.userId ?? null;
    const now = new Date();
    await user.update({
      status,
      status_modification_date: now,
      status_modifier_by: modifierId,
      updated_date: now,
      updated_by: modifierId,
    });

    const updated = await User.findByPk(id, { attributes: USER_SAFE_ATTRIBUTES });
    return res.json({ data: updated.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { id } = req.validated.params;
    if (req.auth.userId !== id) {
      return res.status(403).json({ error: 'You can only change your own password' });
    }

    const { currentPassword, newPassword } = req.validated.body;

    await auth.api.changePassword({
      body: {
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      },
      headers: fromNodeHeaders(req.headers),
    });

    return res.json({ message: 'Password updated successfully' });
  } catch (err) {
    if (err?.statusCode === 400 || err?.status === 400) {
      return res.status(401).json({ error: err.message || 'Current password is incorrect' });
    }
    return next(err);
  }
}

export async function searchUsers(req, res, next) {
  try {
    const { q, limit, offset } = req.validated.query;
    const { rows, count } = await User.findAndCountAll({
      attributes: USER_SAFE_ATTRIBUTES,
      where: {
        visible_flags: true,
        [Op.or]: [
          { email: { [Op.iLike]: `%${q}%` } },
          { username: { [Op.iLike]: `%${q}%` } },
          { name: { [Op.iLike]: `%${q}%` } },
        ],
      },
      limit,
      offset,
      order: [['user_id', 'DESC']],
    });

    return res.json({
      data: rows.map((user) => user.toSafeJSON()),
      meta: { total: count, limit, offset },
    });
  } catch (err) {
    return next(err);
  }
}

export async function uploadUserAvatar(req, res, next) {
  try {
    const { id } = req.validated.params;
    if (req.auth.userId !== id && !isKryptaAdminUser(req.auth?.user)) {
      if (req.file) await fs.unlink(req.file.path).catch(() => {});
      return res.status(403).json({ error: 'You can only update your own avatar' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Avatar image file is required (field: avatar)' });
    }

    const user = await User.findOne({ where: { user_id: id, visible_flags: true } });
    if (!user) {
      await fs.unlink(req.file.path).catch(() => {});
      return res.status(404).json({ error: 'User not found' });
    }

    const oldFilename = extractLocalAvatarFilename(user.image);
    if (oldFilename) {
      await fs.unlink(path.join(AVATAR_UPLOAD_DIR, oldFilename)).catch(() => {});
    }

    await user.update({
      image: `/api/users/${id}/avatar?file=${encodeURIComponent(req.file.filename)}`,
      updated_date: new Date(),
      updated_by: req.auth.userId,
    });

    const updatedUser = await User.findByPk(id, { attributes: USER_SAFE_ATTRIBUTES });
    return res.json({ data: updatedUser.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function getUserAvatar(req, res, next) {
  try {
    const { id } = req.validated.params;
    const user = await User.findOne({
      attributes: ['image'],
      where: { user_id: id, visible_flags: true },
    });

    const filename = extractLocalAvatarFilename(user?.image);
    if (!filename) {
      return res.status(404).json({ error: 'Avatar not found' });
    }

    const filePath = path.join(AVATAR_UPLOAD_DIR, filename);
    return res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'Avatar file not found' });
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteUserAvatar(req, res, next) {
  try {
    const { id } = req.validated.params;
    if (req.auth.userId !== id && !isKryptaAdminUser(req.auth?.user)) {
      return res.status(403).json({ error: 'You can only delete your own avatar' });
    }

    const user = await User.findOne({ where: { user_id: id, visible_flags: true } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const oldFilename = extractLocalAvatarFilename(user.image);
    if (oldFilename) {
      await fs.unlink(path.join(AVATAR_UPLOAD_DIR, oldFilename)).catch(() => {});
    }
    if (user.image !== null) {
      await user.update({
        image: null,
        updated_date: new Date(),
        updated_by: req.auth.userId,
      });
    }

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
