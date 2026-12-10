import crypto from 'node:crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  ServerModel,
  ServerMember,
  ServerInvite,
  Room,
  RoomMember,
  User,
} from '../models/index.js';
import { STATUS_FLAG } from '../constants/status.js';
import { USER_SAFE_ATTRIBUTES } from '../models/user.model.js';
import {
  closeRoomSockets,
  emitToRoom,
  emitToUser,
  joinRoomForUser,
  leaveRoomForUser,
} from '../socket/index.js';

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

    const [channels, members] = await Promise.all([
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
    ]);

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
        channels,
        members: members.map((m) => ({
          server_member_id: m.server_member_id,
          user_id: m.user_id,
          role: m.role,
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

    const membership = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
      return res.status(403).json({ error: 'Only server owner or admin can update server' });
    }

    const server = await ServerModel.findOne({
      where: { server_id: serverId, visible_flags: true },
    });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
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
    const { name, channel_type } = req.validated.body;

    const membership = await ServerMember.findOne({
      where: {
        server_id: serverId,
        user_id: actorId,
        visible_flags: true,
      },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
      return res.status(403).json({ error: 'Only server owner or admin can create channels' });
    }

    const server = await ServerModel.findOne({
      where: { server_id: serverId, visible_flags: true },
    });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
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
    const { name, position } = req.validated.body;

    const membership = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
      return res.status(403).json({ error: 'Only server owner or admin can update channels' });
    }

    const channel = await Room.findOne({
      where: { room_id: roomId, server_id: serverId, visible_flags: true },
    });
    if (!channel) {
      return res.status(404).json({ error: 'Channel not found in this server' });
    }

    await channel.update({
      ...(name !== undefined ? { name } : {}),
      ...(position !== undefined ? { position } : {}),
      updated_date: new Date(),
      updated_by: actorId,
    });

    emitToRoom(roomId, 'room:updated', channel);
    return res.json({ data: channel });
  } catch (err) {
    return next(err);
  }
}

export async function deleteChannel(req, res, next) {
  try {
    const actorId = req.auth.userId;
    const { serverId, roomId } = req.validated.params;

    const membership = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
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

    const membership = await ServerMember.findOne({
      where: {
        server_id: serverId,
        user_id: actorId,
        visible_flags: true,
      },
    });
    if (!membership) {
      return res.status(403).json({ error: 'You are not a member of this server' });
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

    const membership = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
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

    const membership = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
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

    const actor = await ServerMember.findOne({
      where: { server_id: serverId, user_id: actorId, visible_flags: true },
    });
    if (!actor || !['OWNER', 'ADMIN'].includes(actor.role)) {
      return res.status(403).json({ error: 'Only server owner or admin can kick members' });
    }

    const target = await ServerMember.findOne({
      where: { server_id: serverId, user_id: targetUserId, visible_flags: true },
    });
    if (!target) {
      return res.status(404).json({ error: 'Member not found in this server' });
    }
    if (target.role === 'OWNER' || (actor.role === 'ADMIN' && target.role === 'ADMIN')) {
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

    const members = await ServerMember.findAll({
      attributes: ['user_id'],
      where: { server_id: serverId, visible_flags: true },
    });
    const payload = {
      server_id: serverId,
      user_id: targetUserId,
      role,
    };
    for (const m of members) {
      emitToUser(m.user_id, 'server:member_role_updated', payload);
    }

    return res.json({ data: target });
  } catch (err) {
    return next(err);
  }
}
