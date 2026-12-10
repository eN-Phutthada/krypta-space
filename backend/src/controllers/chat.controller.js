import fs from 'node:fs';
import path from 'node:path';
import { Op, Sequelize } from 'sequelize';
import {
    sequelize,
    Room,
    RoomMember,
    Message,
    MessageAttachment,
    MessageReaction,
    User,
} from '../models/index.js';
import { MESSAGE_SAFE_ATTRIBUTES, encryptContentExpr, getMessageSafeAttributes } from '../models/message.model.js';
import { CHAT_UPLOAD_DIR } from '../middlewares/upload.js';
import {
    closeRoomSockets,
    emitToRoom,
    emitToUser,
    getOnlineUserIds,
    isUserOnline,
    leaveRoomForUser,
} from '../socket/index.js';
import { STATUS_FLAG } from '../constants/status.js';
import { PERMISSIONS } from '../constants/permissions.js';
import { hasPermission, resolveMemberPermissions } from '../utils/permissions.js';
import { USER_SAFE_ATTRIBUTES } from '../models/user.model.js';

export async function createRoom(req, res, next) {
    try {
        const actorId = req.auth.userId;
        const { name, is_group, member_ids } = req.validated.body;
        const uniqueMembers = [...new Set([actorId, ...member_ids])];

        const activeUsers = await User.findAll({
            attributes: ['user_id'],
            where: {
                user_id: { [Op.in]: uniqueMembers },
                visible_flags: true,
                status: STATUS_FLAG.ACTIVE,
            },
        });
        if (activeUsers.length !== uniqueMembers.length) {
            return res.status(400).json({ error: 'One or more member_ids are invalid or inactive' });
        }

        if (!is_group && uniqueMembers.length > 2) {
            return res.status(400).json({
                error: 'Direct 1-on-1 room can only have 2 members; enable is_group for group rooms',
            });
        }

        if (!is_group && uniqueMembers.length === 2) {
            const matched = await RoomMember.findAll({
                attributes: ['room_id'],
                where: {
                    user_id: { [Op.in]: uniqueMembers },
                    visible_flags: true,
                },
                group: ['room_id'],
                having: Sequelize.where(
                    Sequelize.fn('COUNT', Sequelize.fn('DISTINCT', Sequelize.col('user_id'))),
                    uniqueMembers.length
                ),
                raw: true,
            });

            if (matched.length > 0) {
                const existingRoom = await Room.findOne({
                    where: {
                        room_id: { [Op.in]: matched.map((m) => m.room_id) },
                        is_group: false,
                        visible_flags: true,
                    },
                });

                if (existingRoom) {
                    return res.status(200).json({ data: existingRoom });
                }
            }
        }

        const room = await sequelize.transaction(async (t) => {
            const createdRoom = await Room.create(
                { name: name ?? null, is_group, created_by: actorId },
                { transaction: t }
            );

            await RoomMember.bulkCreate(
                uniqueMembers.map((userId) => ({
                    room_id: createdRoom.room_id,
                    user_id: userId,
                    role: userId === actorId ? 'OWNER' : 'MEMBER',
                })),
                { transaction: t }
            );

            return createdRoom;
        });

        for (const memberId of uniqueMembers) {
            emitToUser(memberId, 'room:created', room);
        }

        return res.status(201).json({ data: room });
    } catch (err) {
        return next(err);
    }
}

export async function listMyRooms(req, res, next) {
    try {
        const userId = req.auth.userId;
        const memberships = await RoomMember.findAll({
            attributes: ['room_id', 'role', 'last_read_message_id'],
            where: { user_id: userId, visible_flags: true },
        });

        if (memberships.length === 0) {
            return res.json({
                data: []
            });
        }

        const memberMap = new Map(memberships.map((m) => [m.room_id, m]));
        const rooms = await Room.findAll({
            where: { room_id: { [Op.in]: [...memberMap.keys()] }, visible_flags: true },
            order: [['room_id', 'DESC']],
        });

        const unreadConditions = memberships.map((m) => ({
            room_id: m.room_id,
            ...(m.last_read_message_id
                ? { message_id: { [Op.gt]: m.last_read_message_id } }
                : {}),
        }));

        const unreadRows = await Message.findAll({
            attributes: [
                'room_id',
                [Sequelize.fn('COUNT', Sequelize.col('message_id')), 'unread_count'],
            ],
            where: {
                visible_flags: true,
                sender_id: { [Op.ne]: userId },
                [Op.or]: unreadConditions,
            },
            group: ['room_id'],
            raw: true,
        });

        const unreadMap = new Map(
            unreadRows.map((row) => [row.room_id, Number(row.unread_count)])
        );

        const data = rooms.map((r) => {
            const m = memberMap.get(r.room_id);
            return {
                ...r.toJSON(),
                my_role: m?.role ?? 'MEMBER',
                last_read_message_id: m?.last_read_message_id ?? null,
                unread_count: unreadMap.get(r.room_id) ?? 0,
            };
        });

        return res.json({
            data
        });
    } catch (err) {
        return next(err);
    }
}

function sanitizeMessage(row) {
    const item = typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
    if (item.status === STATUS_FLAG.DELETED || !item.visible_flags) {
        item.content = null;
        item.attachments = [];
        item.reactions = [];
    } else {
        item.reactions = item.reactions ?? [];
    }
    if (item.replyTo && (item.replyTo.status === STATUS_FLAG.DELETED || !item.replyTo.visible_flags)) {
        item.replyTo = { ...item.replyTo, content: null };
    }
    return item;
}

const MESSAGE_INCLUDE_REPLY = [
    {
        model: Message,
        as: 'replyTo',
        attributes: getMessageSafeAttributes('replyTo'),
        required: false,
    },
    {
        model: MessageAttachment,
        as: 'attachments',
        attributes: [
            'attachment_id',
            'message_id',
            'room_id',
            'original_name',
            'mime_type',
            'size_bytes',
            'created_date',
        ],
        where: { visible_flags: true },
        required: false,
    },
    {
        model: MessageReaction,
        as: 'reactions',
        attributes: ['emoji', 'user_id'],
        required: false,
    },
];

export async function sendMessage(req, res, next) {
    try {
        const senderId = req.auth.userId;
        const { roomId } = req.validated.params;
        const { content, reply_to_message_id, attachment_ids } = req.validated.body;

        const member = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: senderId,
                visible_flags: true
            },
        });

        if (!member) {
            return res.status(403).json({
                error: 'You are not a member of this room'
            });
        }

        const room = await Room.findOne({
            attributes: ['room_id', 'server_id'],
            where: { room_id: roomId, visible_flags: true },
        });
        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }
        if (room.server_id) {
            const { membership, permissions } = await resolveMemberPermissions(
                room.server_id,
                senderId
            );
            if (!membership || !hasPermission(permissions, PERMISSIONS.SEND_MESSAGES)) {
                return res.status(403).json({ error: 'Missing SEND_MESSAGES permission' });
            }
            if (membership.timeout_until && new Date(membership.timeout_until) > new Date()) {
                return res.status(403).json({
                    error: 'You are timed out from sending messages in this server',
                    timeout_until: membership.timeout_until,
                });
            }
        }

        if (reply_to_message_id) {
            const parentMsg = await Message.findOne({
                attributes: ['message_id'],
                where: {
                    message_id: reply_to_message_id,
                    room_id: roomId,
                },
            });
            if (!parentMsg) {
                return res.status(404).json({ error: 'Replied message not found in this room' });
            }
        }

        const uniqueAttachmentIds = attachment_ids ? [...new Set(attachment_ids)] : [];
        if (uniqueAttachmentIds.length > 0) {
            const foundAttachments = await MessageAttachment.findAll({
                attributes: ['attachment_id'],
                where: {
                    attachment_id: { [Op.in]: uniqueAttachmentIds },
                    room_id: roomId,
                    uploader_id: senderId,
                    message_id: null,
                    visible_flags: true,
                },
            });
            if (foundAttachments.length !== uniqueAttachmentIds.length) {
                return res.status(400).json({
                    error: 'One or more attachment_ids are invalid, already attached, or do not belong to this room',
                });
            }
        }

        const created = await sequelize.transaction(async (t) => {
            const msg = await Message.create(
                {
                    room_id: roomId,
                    sender_id: senderId,
                    reply_to_message_id: reply_to_message_id ?? null,
                    created_by: senderId,
                    content: content ? encryptContentExpr(content) : null,
                },
                { transaction: t }
            );

            if (uniqueAttachmentIds.length > 0) {
                await MessageAttachment.update(
                    { message_id: msg.message_id },
                    {
                        where: {
                            attachment_id: { [Op.in]: uniqueAttachmentIds },
                            room_id: roomId,
                            uploader_id: senderId,
                            message_id: null,
                        },
                        transaction: t,
                    }
                );
            }

            await member.update(
                {
                    last_read_message_id: msg.message_id,
                    last_read_at: new Date(),
                },
                { transaction: t }
            );

            return msg;
        });

        const rawMessage = await Message.findByPk(created.message_id, {
            attributes: MESSAGE_SAFE_ATTRIBUTES,
            include: MESSAGE_INCLUDE_REPLY,
        });

        const message = sanitizeMessage(rawMessage);
        emitToRoom(roomId, 'message:new', message);

        return res.status(201).json({
            data: message
        });
    } catch (err) {
        return next(err);
    }
}

export async function listMessages(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { roomId } = req.validated.params;
        const { limit, offset, before } = req.validated.query;

        const member = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: userId,
                visible_flags: true
            },
        });
        if (!member) {
            return res.status(403).json({ error: 'You are not a member of this room' });
        }

        const whereClause = {
            room_id: roomId,
            ...(before ? { message_id: { [Op.lt]: before } } : {}),
        };

        const [rows, total] = await Promise.all([
            Message.findAll({
                attributes: MESSAGE_SAFE_ATTRIBUTES,
                include: MESSAGE_INCLUDE_REPLY,
                where: whereClause,
                limit: limit + 1,
                ...(before ? {} : { offset }),
                order: [['message_id', 'DESC']],
            }),
            Message.count({ where: { room_id: roomId } }),
        ]);

        const hasMore = rows.length > limit;
        const pageRows = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? pageRows[pageRows.length - 1].message_id : null;

        const sanitizedRows = pageRows.map(sanitizeMessage);

        const roomMembers = await RoomMember.findAll({
            attributes: ['user_id', 'last_read_message_id', 'last_read_at'],
            where: {
                room_id: roomId,
                visible_flags: true,
            },
        });

        return res.json({
            data: sanitizedRows,
            read_receipts: roomMembers,
            meta: {
                total,
                limit,
                offset: before ? 0 : offset,
                has_more: hasMore,
                next_cursor: nextCursor,
            },
        });
    } catch (err) {
        return next(err);
    }
}

export async function editMessage(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { messageId } = req.validated.params;
        const { content } = req.validated.body;

        const message = await Message.findOne({
            where: {
                message_id: messageId,
                visible_flags: true
            },
        });

        if (!message) {
            return res.status(404).json({ error: 'message not found' });
        }

        if (message.sender_id !== userId) {
            return res.status(403).json({ error: 'You can only edit your own messages' });
        }

        await message.update({
            content: encryptContentExpr(content),
            updated_date: new Date(),
            updated_by: userId,
        });

        const rawUpdated = await Message.findByPk(messageId, {
            attributes: MESSAGE_SAFE_ATTRIBUTES,
            include: MESSAGE_INCLUDE_REPLY,
        });

        const updated = sanitizeMessage(rawUpdated);
        emitToRoom(updated.room_id, 'message:updated', updated);

        return res.json({ data: updated });
    } catch (err) {
        return next(err);
    }
}

export async function deleteMessage(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { messageId } = req.validated.params;

        const message = await Message.findOne({
            where: {
                message_id: messageId,
                visible_flags: true
            },
        });

        if (!message) {
            return res.status(404).json({ error: 'Message not found' });
        }

        if (message.sender_id !== userId) {
            const room = await Room.findOne({
                attributes: ['room_id', 'server_id'],
                where: { room_id: message.room_id, visible_flags: true },
            });
            let canManageMessages = false;
            if (room?.server_id) {
                const actorPerms = await resolveMemberPermissions(room.server_id, userId);
                if (
                    actorPerms.membership &&
                    hasPermission(actorPerms.permissions, PERMISSIONS.MANAGE_MESSAGES)
                ) {
                    const targetPerms = await resolveMemberPermissions(
                        room.server_id,
                        message.sender_id
                    );
                    if (
                        actorPerms.membership.role === 'OWNER' ||
                        targetPerms.membership?.role !== 'OWNER'
                    ) {
                        canManageMessages = true;
                    }
                }
            }
            if (!canManageMessages) {
                return res.status(403).json({ error: 'You can only delete your own message' });
            }
        }

        const now = new Date();
        await message.update({
            status: STATUS_FLAG.DELETED,
            visible_flags: false,
            updated_date: now,
            updated_by: userId,
        });

        emitToRoom(message.room_id, 'message:deleted', {
            message_id: message.message_id,
            room_id: message.room_id,
            status: STATUS_FLAG.DELETED,
            visible_flags: false,
            updated_date: now.toISOString(),
        });

        return res.status(204).send();
    } catch (err) {
        return next(err);
    }
}

export async function getRoomDetail(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { roomId } = req.validated.params;

        const myMembership = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: userId,
                visible_flags: true
            },
        });

        if (!myMembership) {
            return res.status(403).json({ error: 'You are not a member of this room' })
        }

        const room = await Room.findOne({
            where: {
                room_id: roomId,
                visible_flags: true,
            },
        });
        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }

        const members = await RoomMember.findAll({
            where: {
                room_id: roomId,
                visible_flags: true
            },
            order: [['created_date', 'ASC']],
        });

        const users = await User.findAll({
            attributes: USER_SAFE_ATTRIBUTES,
            where: {
                user_id: {
                    [Op.in]: members.map((m) => m.user_id)
                }
            },
        });

        const userMap = new Map(users.map((u) => [u.user_id, u.toSafeJSON()]));

        return res.json({
            data: {
                ...room.toJSON(),
                my_role: myMembership.role,
                members: members.map((m) => ({
                    member_id: m.member_id,
                    user_id: m.user_id,
                    role: m.role,
                    joined_date: m.created_date,
                    online: isUserOnline(m.user_id),
                    user: userMap.get(m.user_id) ?? null,
                })),
            },
        });
    } catch (err) {
        return next(err);
    }
}

export async function updateRoom(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { roomId } = req.validated.params;
        const { name } = req.validated.body;

        const membership = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: userId,
                visible_flags: true
            },
        });

        if (!membership || membership.role !== 'OWNER') {
            return res.status(403).json({ error: 'Only room owner can update room setting' });
        }

        const room = await Room.findOne({
            where: {
                room_id: roomId,
                visible_flags: true
            },
        });
        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }
        if (room.server_id) {
            return res.status(400).json({ error: 'Manage server channels through server endpoints' });
        }

        await room.update({
            name,
            updated_date: new Date(),
            updated_by: userId
        });

        emitToRoom(roomId, 'room:updated', room);

        return res.json({ data: room })
    } catch (err) {
        return next(err);
    }
}

export async function deleteRoom(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { roomId } = req.validated.params;

        const membership = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: userId,
                visible_flags: true
            },
        });

        if (!membership || membership.role !== 'OWNER') {
            return res.status(403).json({ error: 'Only room owner can delete this room' });
        }

        const room = await Room.findOne({
            where: {
                room_id: roomId,
                visible_flags: true
            },
        });
        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }
        if (room.server_id) {
            return res.status(400).json({ error: 'Manage server channels through server endpoints' });
        }

        const now = new Date();
        await sequelize.transaction(async (t) => {
            await Room.update({
                status: STATUS_FLAG.DELETED,
                visible_flags: false,
                updated_date: now,
                updated_by: userId,
            },
                {
                    where: {
                        room_id: roomId
                    },
                    transaction: t
                });

            await RoomMember.update({
                visible_flags: false
            },
                {
                    where: {
                        room_id: roomId
                    },
                    transaction: t
                });
        });

        emitToRoom(roomId, 'room:deleted', {
            room_id: roomId,
        });
        closeRoomSockets(roomId);

        return res.status(204).send();
    } catch (err) {
        return next(err);
    }
}

export async function addRoomMembers(req, res, next) {
    try {
        const actorId = req.auth.userId;
        const { roomId } = req.validated.params;
        const { member_ids } = req.validated.body;

        const actor = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: actorId,
                visible_flags: true
            },
        });
        if (!actor || actor.role !== 'OWNER') {
            return res.status(403).json({ error: 'Only room owner can add members' });
        }

        const room = await Room.findOne({
            where: {
                room_id: roomId,
                visible_flags: true
            },
        });
        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }
        if (room.server_id) {
            return res.status(400).json({ error: 'Cannot add members directly to a server channel; use server invites' });
        }
        if (!room.is_group) {
            return res.status(400).json({ error: 'Cannot add members to a direct 1-on-1 room' });
        }

        const uniqueIds = [...new Set(member_ids)];
        const validUsers = await User.findAll({
            attributes: ['user_id'],
            where: {
                user_id: {
                    [Op.in]: uniqueIds
                },
                visible_flags: true,
                status: STATUS_FLAG.ACTIVE
            },
        });
        if (validUsers.length !== uniqueIds.length) {
            return res.status(400).json({ error: 'One or more member_ids are invalid or inactive' });
        }

        for (const targetId of uniqueIds) {
            const existing = await RoomMember.findOne({
                where: {
                    room_id: roomId,
                    user_id: targetId
                }
            });

            if (existing) {
                if (!existing.visible_flags) {
                    await existing.update({
                        visible_flags: true,
                        role: 'MEMBER'
                    });
                }
            } else {
                await RoomMember.create({
                    room_id: roomId,
                    user_id: targetId,
                    role: 'MEMBER'
                });
            }
            emitToUser(targetId, 'room:created', room);
        }

        emitToRoom(roomId, 'room:members_updated', {
            room_id: roomId,
            action: 'added',
            actor_id: actorId,
            target_user_ids: uniqueIds,
        });

        return res.status(200).json({
            message: 'Members added successfully'
        });

    } catch (err) {
        return next(err);
    }
}

export async function removeRoomMember(req, res, next) {
    try {
        const actorId = req.auth.userId;
        const { roomId, userId: targetUserId } = req.validated.params;

        const actor = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: actorId,
                visible_flags: true
            },
        });
        if (!actor) {
            return res.status(403).json({ error: 'You are not member of this room' });
        }

        const isSelfLeave = actorId === targetUserId;
        if (!isSelfLeave && actor.role !== 'OWNER') {
            return res.status(403).json({ error: 'Only room owner can remove other members' });
        }

        const room = await Room.findOne({
            where: {
                room_id: roomId,
                visible_flags: true
            },
        });
        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }
        if (room.server_id) {
            return res.status(400).json({ error: 'Manage server channel members through server endpoints' });
        }

        const target = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: targetUserId,
                visible_flags: true
            },
        });
        if (!target) {
            return res.status(404).json({ error: 'Member not found in this room' })
        }
        if (target.role === 'OWNER' && isSelfLeave) {
            return res.status(400).json({ error: 'Room owner cannot leave; delete the room instead' });
        }

        await target.update({
            visible_flags: false
        });

        emitToUser(targetUserId, 'room:removed', { room_id: roomId });
        leaveRoomForUser(targetUserId, roomId);
        emitToRoom(roomId, 'room:members_updated', {
            room_id: roomId,
            action: isSelfLeave ? 'left' : 'removed',
            actor_id: actorId,
            target_user_ids: [targetUserId],
        });

        return res.status(204).send();
    } catch (err) {
        return next(err);
    }
}

export async function markRoomAsRead(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { roomId } = req.validated.params;
        const { message_id: requestedMessageId } = req.validated.body;

        const member = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: userId,
                visible_flags: true
            },
        });
        if (!member) {
            return res.status(403).json({ error: 'You are not a member of this room' })
        }

        let targetMessage;
        if (requestedMessageId) {
            targetMessage = await Message.findOne({
                attributes: ['message_id'],
                where: {
                    message_id: requestedMessageId,
                    room_id: roomId
                },
            });
            if (!targetMessage) {
                return res.status(404).json({ error: 'Message not found in this room' });
            }
        } else {
            targetMessage = await Message.findOne({
                attributes: ['message_id'],
                where: {
                    room_id: roomId
                },
                order: [['message_id', 'DESC']]
            });
        }

        if (!targetMessage) {
            return res.json({
                data: {
                    room_id: roomId,
                    last_read_message_id: null,
                    last_read_at: null
                },
            });
        }

        const nextReadId = targetMessage.message_id;
        const shouldAdvance = !member.last_read_message_id || nextReadId > member.last_read_message_id;

        if (shouldAdvance) {
            const now = new Date();
            await member.update({
                last_read_message_id: nextReadId,
                last_read_at: now,
            });

            emitToRoom(roomId, 'room:read', {
                room_id: roomId,
                user_id: userId,
                last_read_message_id: nextReadId,
                last_read_at: now.toISOString(),
            });
        }

        return res.json({
            data: {
                room_id: roomId,
                last_read_message_id: member.last_read_message_id,
                last_read_at: member.last_read_at,
            },
        });
    } catch (err) {
        return next(err);
    }
}

export async function getPresence(req, res, next) {
    try {
        return res.json({
            data: {
                online_user_ids: getOnlineUserIds(),
            },
        });
    } catch (err) {
        return next(err);
    }
}

export async function uploadAttachment(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { roomId } = req.validated.params;

        if (!req.file) {
            return res.status(400).json({ error: 'file is required' });
        }

        const member = await RoomMember.findOne({
            where: {
                room_id: roomId,
                user_id: userId,
                visible_flags: true,
            },
        });
        if (!member) {
            fs.unlink(req.file.path, () => { });
            return res.status(403).json({ error: 'You are not a member of this room' });
        }

        const attachment = await MessageAttachment.create({
            room_id: roomId,
            uploader_id: userId,
            original_name: req.file.originalname,
            stored_name: req.file.filename,
            mime_type: req.file.mimetype,
            size_bytes: req.file.size,
        });

        return res.status(201).json({
            data: {
                attachment_id: attachment.attachment_id,
                message_id: attachment.message_id,
                room_id: attachment.room_id,
                original_name: attachment.original_name,
                mime_type: attachment.mime_type,
                size_bytes: attachment.size_bytes,
                created_date: attachment.created_date,
            },
        });
    } catch (err) {
        if (req.file?.path) {
            fs.unlink(req.file.path, () => { });
        }
        return next(err);
    }
}

export async function downloadAttachment(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { attachmentId } = req.validated.params;

        const attachment = await MessageAttachment.findOne({
            where: {
                attachment_id: attachmentId,
                visible_flags: true,
            },
        });
        if (!attachment) {
            return res.status(404).json({ error: 'Attachment not found' });
        }

        const member = await RoomMember.findOne({
            where: {
                room_id: attachment.room_id,
                user_id: userId,
                visible_flags: true,
            },
        });
        if (!member) {
            return res.status(403).json({ error: 'You are not a member of this room' });
        }

        const filePath = path.join(CHAT_UPLOAD_DIR, attachment.stored_name);
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'Attachment file missing on server' });
        }

        res.setHeader('Content-Type', attachment.mime_type);
        res.setHeader(
            'Content-Disposition',
            `inline; filename="${encodeURIComponent(attachment.original_name)}"`
        );
        return res.sendFile(filePath);
    } catch (err) {
        return next(err);
    }
}

export async function toggleMessageReaction(req, res, next) {
    try {
        const userId = req.auth.userId;
        const { messageId } = req.validated.params;
        const { emoji } = req.validated.body;

        const message = await Message.findOne({
            attributes: ['message_id', 'room_id'],
            where: {
                message_id: messageId,
                visible_flags: true
            },
        });
        if (!message) {
            return res.status(404).json({ error: 'Message not found' });
        }

        const member = await RoomMember.findOne({
            where: {
                room_id: message.room_id,
                user_id: userId,
                visible_flags: true
            },
        });
        if (!member) {
            return res.status(403).json({ error: 'You are not a member of this room' });
        }

        const existing = await MessageReaction.findOne({
            where: {
                message_id: messageId,
                user_id: userId,
                emoji
            },
        });

        let action;
        if (existing) {
            await existing.destroy();
            action = 'removed';
        } else {
            await MessageReaction.create({
                message_id: messageId,
                user_id: userId,
                emoji
            });
            action = 'added';
        }

        const reactions = await MessageReaction.findAll({
            attributes: ['emoji', 'user_id'],
            where: {
                message_id: messageId
            }
        });

        const payload = {
            message_id: messageId,
            room_id: message.room_id,
            action,
            user_id: userId,
            emoji,
            reactions
        }

        emitToRoom(message.room_id, 'message:reaction', payload);

        return res.json({ data: payload });
    } catch (err) {
        return next(err);
    }
}