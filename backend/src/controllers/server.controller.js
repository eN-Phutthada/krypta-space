import crypto from 'node:crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  ServerModel,
  ServerMember,
  ServerInvite,
  ServerCategory,
  ServerRole,
  ServerMemberRole,
  ServerBan,
  ServerAuditLog,
  Room,
  RoomMember,
  User,
} from '../models/index.js';
import { DEFAULT_EVERYONE_PERMISSIONS, PERMISSIONS } from '../constants/permissions.js';
import { STATUS_FLAG } from '../constants/status.js';
import { USER_SAFE_ATTRIBUTES } from '../models/user.model.js';
import { recordAuditLog } from '../utils/audit-log.js';
import { hasPermission, resolveMemberPermissions } from '../utils/permissions.js';
import {
  closeRoomSockets,
  emitToRoom,
  emitToUser,
  joinRoomForUser,
  leaveRoomForUser,
} from '../socket/index.js';

async function emitToServerMembers(serverId, event, payload) {
  const members = await ServerMember.findAll({
    attributes: ['user_id'],
    where: { server_id: serverId, visible_flags: true },
  });
  for (const m of members) {
    emitToUser(m.user_id, event, payload);
  }
}

export async function createServer(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { name } = req.validated.body;

    const result = await sequelize.transaction(async (t) => {
      const server = await ServerModel.create(
        {
          name,
          owner_id: actorId,
          created_by: actorId,
        },
        { transaction: t }
      );

      await ServerMember.create(
        {
          server_id: server.server_id,
          user_id: actorId,
          role: 'OWNER',
        },
        { transaction: t }
      );

      await ServerRole.create(
        {
          server_id: server.server_id,
          name: '@everyone',
          position: 0,
          is_default: true,
          permissions: DEFAULT_EVERYONE_PERMISSIONS,
          created_by: actorId,
        },
        { transaction: t }
      );

      const defaultChannel = await Room.create(
        {
          server_id: server.server_id,
          name: 'general',
          is_group: true,
          channel_type: 'TEXT',
          position: 0,
          created_by: actorId,
        },
        { transaction: t }
      );

      await RoomMember.create(
        {
          room_id: defaultChannel.room_id,
          user_id: actorId,
          role: 'OWNER',
        },
        { transaction: t }
      );

      return { server, defaultChannel };
    });

    joinRoomForUser(actorId, result.defaultChannel.room_id);
    emitToUser(actorId, 'room:created', result.defaultChannel);

    return res.status(201).json({
      data: {
        ...result.server.toJSON(),
        my_role: 'OWNER',
        channels: [result.defaultChannel],
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function listMyServers(req, res, next) {
  try {
    const userId = req.auth.userId;
    const memberships = await ServerMember.findAll({
      attributes: ['server_id', 'role'],
      where: {
        user_id: userId,
        visible_flags: true,
      },
    });

    if (memberships.length === 0) {
      return res.json({ data: [] });
    }

    const roleMap = new Map(memberships.map((m) => [m.server_id, m.role]));
    const servers = await ServerModel.findAll({
      where: {
        server_id: { [Op.in]: [...roleMap.keys()] },
        visible_flags: true,
      },
      order: [['server_id', 'DESC']],
    });

    return res.json({
      data: servers.map((s) => ({
        ...s.toJSON(),
        my_role: roleMap.get(s.server_id) ?? 'MEMBER',
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getServerDetail(req, res, next) {
  try {
    const userId = req.auth.userId;
    const { serverId } = req.validated.params;

    const myMembership = await ServerMember.findOne({
      where: {
        server_id: serverId,
        user_id: userId,
        visible_flags: true,
      },
    });
    if (!myMembership) {
      return res.status(403).json({ error: 'You are not a member of this server' });
    }

    const server = await ServerModel.findOne({
      where: {
        server_id: serverId,
        visible_flags: true,
      },
    });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    const activeBan = await ServerBan.findOne({
      where: {
        server_id: server.server_id,
        user_id: userId,
        visible_flags: true,
      },
    });
    if (activeBan) {
      return res.status(403).json({
        error: activeBan.reason
          ? `You are banned from this server (${activeBan.reason})`
          : 'You are banned from this server',
      });
    }

    const [categories, channels, members, roles, memberRoleRows, myPerms] = await Promise.all([
      ServerCategory.findAll({
        where: {
          server_id: serverId,
          visible_flags: true,
        },
        order: [
          ['position', 'ASC'],
          ['category_id', 'ASC'],
        ],
      }),
      Room.findAll({
        where: {
          server_id: serverId,
          visible_flags: true,
        },
        order: [
          ['position', 'ASC'],
          ['room_id', 'ASC'],
        ],
      }),
      ServerMember.findAll({
        where: {
          server_id: serverId,
          visible_flags: true,
        },
        order: [['joined_date', 'ASC']],
      }),
      ServerRole.findAll({
        where: {
          server_id: serverId,
          visible_flags: true,
        },
        order: [
          ['position', 'DESC'],
          ['role_id', 'ASC'],
        ],
      }),
      ServerMemberRole.findAll({
        attributes: ['user_id', 'role_id'],
        where: { server_id: serverId },
      }),
      resolveMemberPermissions(serverId, userId),
    ]);

    const memberRoleMap = new Map();
    for (const row of memberRoleRows) {
      const list = memberRoleMap.get(row.user_id) ?? [];
      list.push(row.role_id);
      memberRoleMap.set(row.user_id, list);
    }

    const users = await User.findAll({
      attributes: USER_SAFE_ATTRIBUTES,
      where: {
        user_id: { [Op.in]: members.map((m) => m.user_id) },
      },
    });
    const userMap = new Map(users.map((u) => [u.user_id, u.toSafeJSON()]));

    return res.json({
      data: {
        ...server.toJSON(),
        my_role: myMembership.role,
        my_timeout_until: myMembership.timeout_until ?? null,
        my_permissions: [...myPerms.permissions],
        roles,
        categories,
        channels,
        members: members.map((m) => ({
          server_member_id: m.server_member_id,
          user_id: m.user_id,
          role: m.role,
          role_ids: memberRoleMap.get(m.user_id) ?? [],
          timeout_until: m.timeout_until ?? null,
          joined_date: m.joined_date,
          user: userMap.get(m.user_id) ?? null,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateServer(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;
    const { name } = req.validated.body;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_SERVER)) {
      return res.status(403).json({ error: 'Missing MANAGE_SERVER permission' });
    }

    const server = await ServerModel.findOne({
      where: { server_id: serverId, visible_flags: true },
    });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    const activeBan = await ServerBan.findOne({
      where: {
        server_id: server.server_id,
        user_id: userId,
        visible_flags: true,
      },
    });
    if (activeBan) {
      return res.status(403).json({
        error: activeBan.reason
          ? `You are banned from this server (${activeBan.reason})`
          : 'You are banned from this server',
      });
    }

    await server.update({
      name,
      updated_date: new Date(),
      updated_by: actorId,
    });

    const members = await ServerMember.findAll({
      attributes: ['user_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    for (const m of members) {
      emitToUser(m.user_id, 'server:updated', server);
    }

    return res.json({ data: server });
  } catch (err) {
    return next(err);
  }
}

export async function deleteServer(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;

    const membership = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!membership || membership.role !== 'OWNER') {
      return res.status(403).json({ error: 'Only server owner can delete this server' });
    }

    const [channels, members] = await Promise.all([
      Room.findAll({ attributes: ['room_id'], where: { server_id: serverId, visible_flags: true } }),
      ServerMember.findAll({ attributes: ['user_id'], where: { server_id: serverId, visible_flags: true } }),
    ]);
    const channelIds = channels.map((c) => c.room_id);
    const now = new Date();

    await sequelize.transaction(async (t) => {
      await ServerModel.update(
        { status: STATUS_FLAG.DELETED, visible_flags: false, updated_date: now, updated_by: actorId },
        { where: { server_id: serverId }, transaction: t }
      );
      await ServerMember.update(
        { visible_flags: false },
        { where: { server_id: serverId }, transaction: t }
      );
      await ServerInvite.update(
        { visible_flags: false },
        { where: { server_id: serverId }, transaction: t }
      );
      await ServerCategory.update(
        { visible_flags: false },
        { where: { server_id: serverId }, transaction: t }
      );
      await ServerRole.update(
        { visible_flags: false },
        { where: { server_id: serverId }, transaction: t }
      );
      await ServerMemberRole.destroy({
        where: { server_id: serverId },
        transaction: t,
      });
      if (channelIds.length > 0) {
        await Room.update(
          { status: STATUS_FLAG.DELETED, visible_flags: false, updated_date: now, updated_by: actorId },
          { where: { room_id: { [Op.in]: channelIds } }, transaction: t }
        );
        await RoomMember.update(
          { visible_flags: false },
          { where: { room_id: { [Op.in]: channelIds } }, transaction: t }
        );
      }
    });

    for (const chId of channelIds) {
      emitToRoom(chId, 'room:deleted', { room_id: chId, server_id: serverId });
      closeRoomSockets(chId);
    }
    for (const m of members) {
      emitToUser(m.user_id, 'server:deleted', { server_id: serverId });
    }

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function createChannel(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;
    const { name, channel_type, category_id } = req.validated.body;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_CHANNELS)) {
      return res.status(403).json({ error: 'Only server owner or admin can create channels' });
    }

    const server = await ServerModel.findOne({
      where: { server_id: serverId, visible_flags: true },
    });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    const activeBan = await ServerBan.findOne({
      where: {
        server_id: server.server_id,
        user_id: userId,
        visible_flags: true,
      },
    });
    if (activeBan) {
      return res.status(403).json({
        error: activeBan.reason
          ? `You are banned from this server (${activeBan.reason})`
          : 'You are banned from this server',
      });
    }

    if (category_id) {
      const category = await ServerCategory.findOne({
        where: { category_id, server_id: serverId, visible_flags: true },
      });
      if (!category) {
        return res.status(404).json({ error: 'Category not found in this server' });
      }
    }

    const { channel, serverMembers } = await sequelize.transaction(async (t) => {
      const members = await ServerMember.findAll({
        attributes: ['user_id', 'role'],
        where: {
          server_id: serverId,
          visible_flags: true,
        },
        transaction: t,
      });

      const maxPos =
        (await Room.max('position', {
          where: { server_id: serverId, visible_flags: true },
          transaction: t,
        })) ?? -1;

      const created = await Room.create(
        {
          server_id: serverId,
          category_id: category_id ?? null,
          name,
          is_group: true,
          channel_type,
          position: Number(maxPos) + 1,
          created_by: actorId,
        },
        { transaction: t }
      );

      await RoomMember.bulkCreate(
        members.map((m) => ({
          room_id: created.room_id,
          user_id: m.user_id,
          role: m.role === 'OWNER' ? 'OWNER' : 'MEMBER',
        })),
        { transaction: t }
      );

      return { channel: created, serverMembers: members };
    });

    for (const m of serverMembers) {
      joinRoomForUser(m.user_id, channel.room_id);
      emitToUser(m.user_id, 'room:created', channel);
    }

    return res.status(201).json({ data: channel });
  } catch (err) {
    return next(err);
  }
}

export async function updateChannel(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, roomId } = req.validated.params;
    const { name, position, category_id } = req.validated.body;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_CHANNELS)) {
      return res.status(403).json({ error: 'Only server owner or admin can update channels' });
    }

    const channel = await Room.findOne({
      where: { room_id: roomId, server_id: serverId, visible_flags: true },
    });
    if (!channel) {
      return res.status(404).json({ error: 'Channel not found in this server' });
    }

    if (category_id) {
      const category = await ServerCategory.findOne({
        where: { category_id, server_id: serverId, visible_flags: true },
      });
      if (!category) {
        return res.status(404).json({ error: 'Category not found in this server' });
      }
    }

    await channel.update({
      ...(name !== undefined ? { name } : {}),
      ...(position !== undefined ? { position } : {}),
      ...(category_id !== undefined ? { category_id } : {}),
      updated_date: new Date(),
      updated_by: actorId,
    });

    emitToRoom(roomId, 'room:updated', channel);
    return res.json({ data: channel });
  } catch (err) {
    return next(err);
  }
}

export async function createCategory(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;
    const { name } = req.validated.body;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_CHANNELS)) {
      return res.status(403).json({ error: 'Only server owner or admin can create categories' });
    }

    const category = await sequelize.transaction(async (t) => {
      const maxPos =
        (await ServerCategory.max('position', {
          where: { server_id: serverId, visible_flags: true },
          transaction: t,
        })) ?? -1;

      return ServerCategory.create(
        {
          server_id: serverId,
          name,
          position: Number(maxPos) + 1,
          created_by: actorId,
        },
        { transaction: t }
      );
    });

    const members = await ServerMember.findAll({
      attributes: ['user_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    for (const m of members) {
      emitToUser(m.user_id, 'server:category_updated', { server_id: serverId });
    }

    return res.status(201).json({ data: category });
  } catch (err) {
    return next(err);
  }
}

export async function updateCategory(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, categoryId } = req.validated.params;
    const { name, position } = req.validated.body;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_CHANNELS)) {
      return res.status(403).json({ error: 'Only server owner or admin can update categories' });
    }

    const category = await ServerCategory.findOne({
      where: { category_id: categoryId, server_id: serverId, visible_flags: true },
    });
    if (!category) {
      return res.status(404).json({ error: 'Category not found in this server' });
    }

    await category.update({
      ...(name !== undefined ? { name } : {}),
      ...(position !== undefined ? { position } : {}),
    });

    const members = await ServerMember.findAll({
      attributes: ['user_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    for (const m of members) {
      emitToUser(m.user_id, 'server:category_updated', { server_id: serverId });
    }

    return res.json({ data: category });
  } catch (err) {
    return next(err);
  }
}

export async function deleteCategory(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, categoryId } = req.validated.params;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_CHANNELS)) {
      return res.status(403).json({ error: 'Only server owner or admin can delete categories' });
    }

    const category = await ServerCategory.findOne({
      where: { category_id: categoryId, server_id: serverId, visible_flags: true },
    });
    if (!category) {
      return res.status(404).json({ error: 'Category not found in this server' });
    }

    await sequelize.transaction(async (t) => {
      await Room.update(
        { category_id: null },
        { where: { server_id: serverId, category_id: categoryId }, transaction: t }
      );
      await category.update({ visible_flags: false }, { transaction: t });
    });

    const members = await ServerMember.findAll({
      attributes: ['user_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    for (const m of members) {
      emitToUser(m.user_id, 'server:category_updated', { server_id: serverId });
    }

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function deleteChannel(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, roomId } = req.validated.params;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_CHANNELS)) {
      return res.status(403).json({ error: 'Only server owner or admin can delete channels' });
    }

    const channel = await Room.findOne({
      where: { room_id: roomId, server_id: serverId, visible_flags: true },
    });
    if (!channel) {
      return res.status(404).json({ error: 'Channel not found in this server' });
    }

    const now = new Date();
    const deleted = await sequelize.transaction(async (t) => {
      const activeCount = await Room.count({
        where: { server_id: serverId, visible_flags: true },
        transaction: t,
      });
      if (activeCount <= 1) {
        return false;
      }

      await channel.update(
        { status: STATUS_FLAG.DELETED, visible_flags: false, updated_date: now, updated_by: actorId },
        { transaction: t }
      );
      await RoomMember.update(
        { visible_flags: false },
        { where: { room_id: roomId }, transaction: t }
      );
      return true;
    });

    if (!deleted) {
      return res.status(400).json({ error: 'Cannot delete the last channel in a server' });
    }

    emitToRoom(roomId, 'room:deleted', { room_id: roomId, server_id: serverId });
    closeRoomSockets(roomId);

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function createInvite(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;
    const { max_uses, expires_in_hours } = req.validated.body;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership) {
      return res.status(403).json({ error: 'You are not a member of this server' });
    }
    if (!hasPermission(permissions, PERMISSIONS.CREATE_INVITES)) {
      return res.status(403).json({ error: 'Missing CREATE_INVITES permission' });
    }

    const code = crypto.randomBytes(6).toString('base64url').slice(0, 8);
    const expiresAt = expires_in_hours
      ? new Date(Date.now() + expires_in_hours * 60 * 60 * 1000)
      : null;

    const invite = await ServerInvite.create({
      server_id: serverId,
      code,
      created_by: actorId,
      max_uses: max_uses ?? null,
      expires_at: expiresAt,
    });

    return res.status(201).json({ data: invite });
  } catch (err) {
    return next(err);
  }
}

export async function listInvites(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_INVITES)) {
      return res.status(403).json({ error: 'Only server owner or admin can view invites' });
    }

    const invites = await ServerInvite.findAll({
      where: { server_id: serverId, visible_flags: true },
      order: [['invite_id', 'DESC']],
    });

    return res.json({ data: invites });
  } catch (err) {
    return next(err);
  }
}

export async function revokeInvite(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, inviteId } = req.validated.params;

    const { membership, permissions } = await resolveMemberPermissions(serverId, actorId);
    if (!membership || !hasPermission(permissions, PERMISSIONS.MANAGE_INVITES)) {
      return res.status(403).json({ error: 'Only server owner or admin can revoke invites' });
    }

    const invite = await ServerInvite.findOne({
      where: { invite_id: inviteId, server_id: serverId, visible_flags: true },
    });
    if (!invite) {
      return res.status(404).json({ error: 'Invite not found' });
    }

    await invite.update({ visible_flags: false });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function getInvitePreview(req, res, next) {
  try {
    const userId = req.auth.userId;
    const { code } = req.validated.params;
    const invite = await ServerInvite.findOne({
      where: { code, visible_flags: true },
    });
    if (!invite) {
      return res.status(404).json({ error: 'Invite not found' });
    }

    if (invite.expires_at && invite.expires_at < new Date()) {
      return res.status(410).json({ error: 'Invite has expired' });
    }

    if (invite.max_uses !== null && invite.uses_count >= invite.max_uses) {
      return res.status(410).json({ error: 'Invite has reached maximum uses' });
    }

    const server = await ServerModel.findOne({
      attributes: ['server_id', 'name', 'created_date'],
      where: { server_id: invite.server_id, visible_flags: true },
    });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    const activeBan = await ServerBan.findOne({
      where: {
        server_id: server.server_id,
        user_id: userId,
        visible_flags: true,
      },
    });
    if (activeBan) {
      return res.status(403).json({
        error: activeBan.reason
          ? `You are banned from this server (${activeBan.reason})`
          : 'You are banned from this server',
      });
    }

    const memberCount = await ServerMember.count({
      where: { server_id: server.server_id, visible_flags: true },
    });

    return res.json({
      data: {
        code: invite.code,
        expires_at: invite.expires_at,
        max_uses: invite.max_uses,
        uses_count: invite.uses_count,
        server: {
          ...server.toJSON(),
          member_count: memberCount,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function joinByInvite(req, res, next) {
  try {
    const userId = req.auth.userId;
    const { code } = req.validated.params;

    const invite = await ServerInvite.findOne({
      where: { code, visible_flags: true },
    });
    if (!invite) {
      return res.status(404).json({ error: 'Invite not found' });
    }

    if (invite.expires_at && invite.expires_at < new Date()) {
      return res.status(410).json({ error: 'Invite has expired' });
    }

    if (invite.max_uses !== null && invite.uses_count >= invite.max_uses) {
      return res.status(410).json({ error: 'Invite has reached maximum uses' });
    }

    const server = await ServerModel.findOne({
      where: {
        server_id: invite.server_id,
        visible_flags: true,
      },
    });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    const activeBan = await ServerBan.findOne({
      where: {
        server_id: server.server_id,
        user_id: userId,
        visible_flags: true,
      },
    });
    if (activeBan) {
      return res.status(403).json({
        error: activeBan.reason
          ? `You are banned from this server (${activeBan.reason})`
          : 'You are banned from this server',
      });
    }

    const joinResult = await sequelize.transaction(async (t) => {
      const existingMember = await ServerMember.findOne({
        where: {
          server_id: server.server_id,
          user_id: userId,
          visible_flags: true,
        },
        transaction: t,
      });
      if (existingMember) {
        return { status: 'already_member', channels: [] };
      }

      // Atomic quota and expiry check to prevent race conditions under concurrent joins
      const [affectedRows] = await ServerInvite.update(
        { uses_count: sequelize.literal('"uses_count" + 1') },
        {
          where: {
            invite_id: invite.invite_id,
            visible_flags: true,
            [Op.or]: [{ expires_at: null }, { expires_at: { [Op.gt]: new Date() } }],
            ...(invite.max_uses !== null ? { uses_count: { [Op.lt]: invite.max_uses } } : {}),
          },
          transaction: t,
        }
      );

      if (affectedRows === 0) {
        return { status: 'invalid_invite', channels: [] };
      }

      const channels = await Room.findAll({
        where: {
          server_id: server.server_id,
          visible_flags: true,
        },
        transaction: t,
      });

      const [member, created] = await ServerMember.findOrCreate({
        where: { server_id: server.server_id, user_id: userId },
        defaults: { role: 'MEMBER', visible_flags: true },
        transaction: t,
      });
      if (!created && !member.visible_flags) {
        await member.update(
          { visible_flags: true, role: 'MEMBER', joined_date: new Date() },
          { transaction: t }
        );
      }

      for (const ch of channels) {
        const [rm, rmCreated] = await RoomMember.findOrCreate({
          where: { room_id: ch.room_id, user_id: userId },
          defaults: { role: 'MEMBER', visible_flags: true },
          transaction: t,
        });
        if (!rmCreated && !rm.visible_flags) {
          await rm.update({ visible_flags: true, role: 'MEMBER' }, { transaction: t });
        }
      }

      return { status: 'joined', channels };
    });

    if (joinResult.status === 'already_member') {
      return res.json({ data: server, already_member: true });
    }
    if (joinResult.status === 'invalid_invite') {
      return res.status(410).json({ error: 'Invite has expired or reached maximum uses' });
    }

    for (const ch of joinResult.channels) {
      joinRoomForUser(userId, ch.room_id);
      emitToUser(userId, 'room:created', ch);
      emitToRoom(ch.room_id, 'room:members_updated', {
        room_id: ch.room_id,
        action: 'joined',
        target_user_ids: [userId],
      });
    }

    return res.status(200).json({ data: server, joined: true });
  } catch (err) {
    return next(err);
  }
}

export async function leaveServer(req, res, next) {
  try {
    const userId = req.auth.userId;
    const { serverId } = req.validated.params;

    const membership = await ServerMember.findOne({
      where: { server_id: serverId, user_id: userId, visible_flags: true },
    });
    if (!membership) {
      return res.status(404).json({ error: 'You are not a member of this server' });
    }
    if (membership.role === 'OWNER') {
      return res.status(400).json({ error: 'Server owner cannot leave; delete the server instead' });
    }

    const channels = await Room.findAll({
      attributes: ['room_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    const channelIds = channels.map((c) => c.room_id);

    await sequelize.transaction(async (t) => {
      await membership.update({ visible_flags: false }, { transaction: t });
      if (channelIds.length > 0) {
        await RoomMember.update(
          { visible_flags: false },
          { where: { room_id: { [Op.in]: channelIds }, user_id: userId }, transaction: t }
        );
      }
    });

    for (const chId of channelIds) {
      leaveRoomForUser(userId, chId);
      emitToRoom(chId, 'room:members_updated', {
        room_id: chId,
        action: 'left',
        actor_id: userId,
        target_user_ids: [userId],
      });
    }
    emitToUser(userId, 'server:removed', { server_id: serverId });

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function kickServerMember(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, userId: targetUserId } = req.validated.params;

    if (actorId === targetUserId) {
      return res.status(400).json({ error: 'Use leave endpoint to leave the server' });
    }

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.KICK_MEMBERS)) {
      return res.status(403).json({ error: 'Missing KICK_MEMBERS permission' });
    }

    const targetPerms = await resolveMemberPermissions(serverId, targetUserId);
    const target = targetPerms.membership;
    if (!target) {
      return res.status(404).json({ error: 'Member not found in this server' });
    }
    if (
      target.role === 'OWNER' ||
      (actorPerms.membership.role !== 'OWNER' &&
        targetPerms.highestPosition >= actorPerms.highestPosition)
    ) {
      return res.status(403).json({ error: 'Insufficient permissions to kick this member' });
    }

    const channels = await Room.findAll({
      attributes: ['room_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    const channelIds = channels.map((c) => c.room_id);

    await sequelize.transaction(async (t) => {
      await target.update({ visible_flags: false }, { transaction: t });
      if (channelIds.length > 0) {
        await RoomMember.update(
          { visible_flags: false },
          { where: { room_id: { [Op.in]: channelIds }, user_id: targetUserId }, transaction: t }
        );
      }
      await ServerMemberRole.destroy({
        where: { server_id: serverId, user_id: targetUserId },
        transaction: t,
      });
      await recordAuditLog({
        serverId,
        actorId,
        action: 'MEMBER_KICK',
        targetId: targetUserId,
        targetType: 'USER',
        transaction: t,
      });
    });

    for (const chId of channelIds) {
      leaveRoomForUser(targetUserId, chId);
      emitToRoom(chId, 'room:members_updated', {
        room_id: chId,
        action: 'removed',
        actor_id: actorId,
        target_user_ids: [targetUserId],
      });
    }
    emitToUser(targetUserId, 'server:removed', { server_id: serverId });

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function updateServerMemberRole(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, userId: targetUserId } = req.validated.params;
    const { role } = req.validated.body;

    const actor = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!actor || actor.role !== 'OWNER') {
      return res.status(403).json({ error: 'Only server owner can change member roles' });
    }

    const target = await ServerMember.findOne({
      where: { server_id: serverId, user_id: targetUserId, visible_flags: true },
    });
    if (!target) {
      return res.status(404).json({ error: 'Member not found in this server' });
    }
    if (target.role === 'OWNER') {
      return res.status(400).json({ error: 'Cannot change role of the server owner' });
    }

    await target.update({ role });

    const payload = {
      server_id: serverId,
      user_id: targetUserId,
      role,
    };
    await emitToServerMembers(serverId, 'server:member_role_updated', payload);

    return res.json({ data: target });
  } catch (err) {
    return next(err);
  }
}

export async function createRole(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;
    const { name, color, permissions } = req.validated.body;

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.MANAGE_ROLES)) {
      return res.status(403).json({ error: 'Missing MANAGE_ROLES permission' });
    }

    if (
      permissions.includes(PERMISSIONS.ADMINISTRATOR) &&
      !actorPerms.permissions.has(PERMISSIONS.ADMINISTRATOR)
    ) {
      return res.status(403).json({ error: 'Cannot grant ADMINISTRATOR without having it' });
    }

    const role = await sequelize.transaction(async (t) => {
      const maxPos =
        (await ServerRole.max('position', {
          where: { server_id: serverId, visible_flags: true },
          transaction: t,
        })) ?? 0;

      return ServerRole.create(
        {
          server_id: serverId,
          name,
          color: color ?? null,
          position: Math.max(1, Number(maxPos) + 1),
          permissions: [...new Set(permissions)],
          is_default: false,
          created_by: actorId,
        },
        { transaction: t }
      );
    });

    await emitToServerMembers(serverId, 'server:roles_updated', { server_id: serverId });
    return res.status(201).json({ data: role });
  } catch (err) {
    return next(err);
  }
}

export async function updateRole(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, roleId } = req.validated.params;
    const { name, color, position, permissions } = req.validated.body;

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.MANAGE_ROLES)) {
      return res.status(403).json({ error: 'Missing MANAGE_ROLES permission' });
    }

    const role = await ServerRole.findOne({
      where: { role_id: roleId, server_id: serverId, visible_flags: true },
    });
    if (!role) {
      return res.status(404).json({ error: 'Role not found in this server' });
    }

    if (
      !role.is_default &&
      actorPerms.membership.role !== 'OWNER' &&
      role.position >= actorPerms.highestPosition
    ) {
      return res.status(403).json({ error: 'Cannot edit a role equal to or higher than yours' });
    }

    if (permissions !== undefined) {
      if (role.is_default && permissions.includes(PERMISSIONS.ADMINISTRATOR)) {
        return res.status(400).json({ error: 'Cannot grant ADMINISTRATOR to @everyone' });
      }
      if (
        permissions.includes(PERMISSIONS.ADMINISTRATOR) &&
        !actorPerms.permissions.has(PERMISSIONS.ADMINISTRATOR)
      ) {
        return res.status(403).json({ error: 'Cannot grant ADMINISTRATOR without having it' });
      }
    }

    const updates = {};
    if (!role.is_default && name !== undefined) updates.name = name;
    if (color !== undefined) updates.color = color;
    if (!role.is_default && position !== undefined) updates.position = Math.max(1, position);
    if (permissions !== undefined) updates.permissions = [...new Set(permissions)];

    await role.update(updates);
    await emitToServerMembers(serverId, 'server:roles_updated', { server_id: serverId });
    return res.json({ data: role });
  } catch (err) {
    return next(err);
  }
}

export async function deleteRole(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, roleId } = req.validated.params;

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.MANAGE_ROLES)) {
      return res.status(403).json({ error: 'Missing MANAGE_ROLES permission' });
    }

    const role = await ServerRole.findOne({
      where: { role_id: roleId, server_id: serverId, visible_flags: true },
    });
    if (!role) {
      return res.status(404).json({ error: 'Role not found in this server' });
    }
    if (role.is_default) {
      return res.status(400).json({ error: 'Cannot delete the default @everyone role' });
    }
    if (actorPerms.membership.role !== 'OWNER' && role.position >= actorPerms.highestPosition) {
      return res.status(403).json({ error: 'Cannot delete a role equal to or higher than yours' });
    }

    await sequelize.transaction(async (t) => {
      await role.update({ visible_flags: false }, { transaction: t });
      await ServerMemberRole.destroy({
        where: { server_id: serverId, role_id: roleId },
        transaction: t,
      });
    });

    await emitToServerMembers(serverId, 'server:roles_updated', { server_id: serverId });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function updateMemberRoles(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, userId: targetUserId } = req.validated.params;
    const uniqueRoleIds = [...new Set(req.validated.body.role_ids)];

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.MANAGE_ROLES)) {
      return res.status(403).json({ error: 'Missing MANAGE_ROLES permission' });
    }

    const targetMember = await ServerMember.findOne({
      where: { server_id: serverId, user_id: targetUserId, visible_flags: true },
    });
    if (!targetMember) {
      return res.status(404).json({ error: 'Member not found in this server' });
    }

    if (uniqueRoleIds.length > 0) {
      const validRoles = await ServerRole.findAll({
        where: {
          server_id: serverId,
          role_id: { [Op.in]: uniqueRoleIds },
          is_default: false,
          visible_flags: true,
        },
      });
      if (validRoles.length !== uniqueRoleIds.length) {
        return res.status(400).json({ error: 'One or more role_ids are invalid for this server' });
      }
      if (
        actorPerms.membership.role !== 'OWNER' &&
        validRoles.some((r) => r.position >= actorPerms.highestPosition)
      ) {
        return res
          .status(403)
          .json({ error: 'Cannot assign a role equal to or higher than yours' });
      }
    }

    await sequelize.transaction(async (t) => {
      await ServerMemberRole.destroy({
        where: { server_id: serverId, user_id: targetUserId },
        transaction: t,
      });
      if (uniqueRoleIds.length > 0) {
        await ServerMemberRole.bulkCreate(
          uniqueRoleIds.map((roleId) => ({
            server_id: serverId,
            user_id: targetUserId,
            role_id: roleId,
          })),
          { transaction: t }
        );
      }
    });

    await emitToServerMembers(serverId, 'server:member_roles_updated', {
      server_id: serverId,
      user_id: targetUserId,
      role_ids: uniqueRoleIds,
    });
    await recordAuditLog({
      serverId,
      actorId,
      action: 'MEMBER_ROLES_UPDATE',
      targetId: targetUserId,
      targetType: 'USER',
      metadata: { role_ids: uniqueRoleIds },
    });

    return res.json({ data: { user_id: targetUserId, role_ids: uniqueRoleIds } });
  } catch (err) {
    return next(err);
  }
}

export async function listServerBans(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.BAN_MEMBERS)) {
      return res.status(403).json({ error: 'Missing BAN_MEMBERS permission' });
    }

    const bans = await ServerBan.findAll({
      where: { server_id: serverId, visible_flags: true },
      order: [['created_date', 'DESC']],
    });

    const userIds = [
      ...new Set(bans.flatMap((b) => [b.user_id, b.banned_by]).filter(Boolean)),
    ];
    const users =
      userIds.length > 0
        ? await User.findAll({
            attributes: USER_SAFE_ATTRIBUTES,
            where: { user_id: { [Op.in]: userIds } },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.user_id, u.toSafeJSON()]));

    return res.json({
      data: bans.map((b) => ({
        ...b.toJSON(),
        user: userMap.get(b.user_id) ?? null,
        banned_by_user: userMap.get(b.banned_by) ?? null,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function banServerMember(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, userId: targetUserId } = req.validated.params;
    const { reason } = req.validated.body;

    if (actorId === targetUserId) {
      return res.status(400).json({ error: 'You cannot ban yourself' });
    }

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.BAN_MEMBERS)) {
      return res.status(403).json({ error: 'Missing BAN_MEMBERS permission' });
    }

    const targetPerms = await resolveMemberPermissions(serverId, targetUserId);
    if (targetPerms.membership) {
      if (
        targetPerms.membership.role === 'OWNER' ||
        (actorPerms.membership.role !== 'OWNER' &&
          targetPerms.highestPosition >= actorPerms.highestPosition)
      ) {
        return res.status(403).json({ error: 'Insufficient permissions to ban this member' });
      }
    }

    const channels = await Room.findAll({
      attributes: ['room_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    const channelIds = channels.map((c) => c.room_id);

    const ban = await sequelize.transaction(async (t) => {
      const [record, created] = await ServerBan.findOrCreate({
        where: { server_id: serverId, user_id: targetUserId },
        defaults: {
          banned_by: actorId,
          reason: reason ?? null,
          visible_flags: true,
        },
        transaction: t,
      });
      if (!created) {
        await record.update(
          {
            banned_by: actorId,
            reason: reason ?? null,
            created_date: new Date(),
            visible_flags: true,
          },
          { transaction: t }
        );
      }

      if (targetPerms.membership) {
        await targetPerms.membership.update({ visible_flags: false }, { transaction: t });
      }
      if (channelIds.length > 0) {
        await RoomMember.update(
          { visible_flags: false },
          { where: { room_id: { [Op.in]: channelIds }, user_id: targetUserId }, transaction: t }
        );
      }
      await ServerMemberRole.destroy({
        where: { server_id: serverId, user_id: targetUserId },
        transaction: t,
      });

      await recordAuditLog({
        serverId,
        actorId,
        action: 'MEMBER_BAN',
        targetId: targetUserId,
        targetType: 'USER',
        reason: reason ?? null,
        transaction: t,
      });

      return record;
    });

    for (const chId of channelIds) {
      leaveRoomForUser(targetUserId, chId);
      emitToRoom(chId, 'room:members_updated', {
        room_id: chId,
        action: 'removed',
        actor_id: actorId,
        target_user_ids: [targetUserId],
      });
    }
    emitToUser(targetUserId, 'server:removed', { server_id: serverId, banned: true });

    return res.status(201).json({ data: ban });
  } catch (err) {
    return next(err);
  }
}

export async function unbanServerMember(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, userId: targetUserId } = req.validated.params;

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (!actorPerms.membership || !hasPermission(actorPerms.permissions, PERMISSIONS.BAN_MEMBERS)) {
      return res.status(403).json({ error: 'Missing BAN_MEMBERS permission' });
    }

    const ban = await ServerBan.findOne({
      where: { server_id: serverId, user_id: targetUserId, visible_flags: true },
    });
    if (!ban) {
      return res.status(404).json({ error: 'Ban record not found' });
    }

    await sequelize.transaction(async (t) => {
      await ban.update({ visible_flags: false }, { transaction: t });
      await recordAuditLog({
        serverId,
        actorId,
        action: 'MEMBER_UNBAN',
        targetId: targetUserId,
        targetType: 'USER',
        transaction: t,
      });
    });

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function timeoutServerMember(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, userId: targetUserId } = req.validated.params;
    const { duration_minutes, reason } = req.validated.body;

    if (actorId === targetUserId) {
      return res.status(400).json({ error: 'You cannot timeout yourself' });
    }

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (
      !actorPerms.membership ||
      !hasPermission(actorPerms.permissions, PERMISSIONS.MODERATE_MEMBERS)
    ) {
      return res.status(403).json({ error: 'Missing MODERATE_MEMBERS permission' });
    }

    const targetPerms = await resolveMemberPermissions(serverId, targetUserId);
    const target = targetPerms.membership;
    if (!target) {
      return res.status(404).json({ error: 'Member not found in this server' });
    }
    if (
      target.role === 'OWNER' ||
      (actorPerms.membership.role !== 'OWNER' &&
        targetPerms.highestPosition >= actorPerms.highestPosition)
    ) {
      return res.status(403).json({ error: 'Insufficient permissions to timeout this member' });
    }

    const timeoutUntil =
      duration_minutes > 0 ? new Date(Date.now() + duration_minutes * 60 * 1000) : null;

    await sequelize.transaction(async (t) => {
      await target.update({ timeout_until: timeoutUntil }, { transaction: t });
      await recordAuditLog({
        serverId,
        actorId,
        action: duration_minutes > 0 ? 'MEMBER_TIMEOUT' : 'MEMBER_TIMEOUT_CLEAR',
        targetId: targetUserId,
        targetType: 'USER',
        reason: reason ?? null,
        metadata: { duration_minutes, timeout_until: timeoutUntil?.toISOString() ?? null },
        transaction: t,
      });
    });

    await emitToServerMembers(serverId, 'server:member_timeout_updated', {
      server_id: serverId,
      user_id: targetUserId,
      timeout_until: timeoutUntil?.toISOString() ?? null,
    });

    return res.json({
      data: {
        user_id: targetUserId,
        timeout_until: timeoutUntil,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function listAuditLogs(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId } = req.validated.params;
    const { limit, offset } = req.validated.query;

    const actorPerms = await resolveMemberPermissions(serverId, actorId);
    if (
      !actorPerms.membership ||
      (!hasPermission(actorPerms.permissions, PERMISSIONS.VIEW_AUDIT_LOG) &&
        !hasPermission(actorPerms.permissions, PERMISSIONS.MANAGE_SERVER))
    ) {
      return res.status(403).json({ error: 'Missing VIEW_AUDIT_LOG permission' });
    }

    const { rows, count } = await ServerAuditLog.findAndCountAll({
      where: { server_id: serverId },
      limit,
      offset,
      order: [['created_date', 'DESC']],
    });

    const userIds = [
      ...new Set(
        rows
          .flatMap((r) => [r.actor_id, r.target_type === 'USER' ? r.target_id : null])
          .filter(Boolean)
      ),
    ];
    const users =
      userIds.length > 0
        ? await User.findAll({
            attributes: USER_SAFE_ATTRIBUTES,
            where: { user_id: { [Op.in]: userIds } },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.user_id, u.toSafeJSON()]));

    return res.json({
      data: rows.map((r) => ({
        ...r.toJSON(),
        actor: userMap.get(r.actor_id) ?? null,
        target_user: r.target_type === 'USER' && r.target_id ? userMap.get(r.target_id) ?? null : null,
      })),
      meta: { total: count, limit, offset },
    });
  } catch (err) {
    return next(err);
  }
}
