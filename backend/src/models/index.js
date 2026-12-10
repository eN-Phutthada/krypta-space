import { sequelize } from '../config/database.js';
import { User } from './user.model.js';
import { Room } from './room.model.js';
import { RoomMember } from './room-member.model.js';
import { Message } from './message.model.js';
import { MessageAttachment } from './message-attachment.model.js';
import { MessageReaction } from './message-reaction.model.js';
import { ServerModel } from './server.model.js';
import { ServerMember } from './server-member.model.js';
import { ServerInvite } from './server-invite.model.js';
import { ServerCategory } from './server-category.model.js';
import { ServerRole } from './server-role.model.js';
import { ServerMemberRole } from './server-member-role.model.js';
import { ServerBan } from './server-ban.model.js';
import { ServerAuditLog } from './server-audit-log.model.js';

// User <-> RoomMember
User.hasMany(RoomMember, {
  as: 'roomMemberships',
  foreignKey: 'user_id',
  sourceKey: 'user_id',
  onDelete: 'CASCADE',
});
RoomMember.belongsTo(User, {
  as: 'user',
  foreignKey: 'user_id',
  targetKey: 'user_id',
});

// Room <-> RoomMember
Room.hasMany(RoomMember, {
  as: 'members',
  foreignKey: 'room_id',
  sourceKey: 'room_id',
  onDelete: 'CASCADE',
});
RoomMember.belongsTo(Room, {
  as: 'room',
  foreignKey: 'room_id',
  targetKey: 'room_id',
});

// Room <-> Message
Room.hasMany(Message, {
  as: 'messages',
  foreignKey: 'room_id',
  sourceKey: 'room_id',
  onDelete: 'CASCADE',
});
Message.belongsTo(Room, {
  as: 'room',
  foreignKey: 'room_id',
  targetKey: 'room_id',
});

// User <-> Message (sender)
User.hasMany(Message, {
  as: 'sentMessages',
  foreignKey: 'sender_id',
  sourceKey: 'user_id',
  onDelete: 'CASCADE',
});
Message.belongsTo(User, {
  as: 'sender',
  foreignKey: 'sender_id',
  targetKey: 'user_id',
});

// Message <-> Message (Reply / Quote)
Message.belongsTo(Message, {
  as: 'replyTo',
  foreignKey: 'reply_to_message_id',
  targetKey: 'message_id',
  onDelete: 'SET NULL',
});

// RoomMember -> Message (last_read_message_id)
RoomMember.belongsTo(Message, {
  as: 'lastReadMessage',
  foreignKey: 'last_read_message_id',
  targetKey: 'message_id',
  onDelete: 'SET NULL',
});

// Room <-> MessageAttachment
Room.hasMany(MessageAttachment, {
  as: 'attachments',
  foreignKey: 'room_id',
  sourceKey: 'room_id',
  onDelete: 'CASCADE',
});
MessageAttachment.belongsTo(Room, {
  as: 'room',
  foreignKey: 'room_id',
  targetKey: 'room_id',
});

// Message <-> MessageAttachment
Message.hasMany(MessageAttachment, {
  as: 'attachments',
  foreignKey: 'message_id',
  sourceKey: 'message_id',
  onDelete: 'CASCADE',
});
MessageAttachment.belongsTo(Message, {
  as: 'message',
  foreignKey: 'message_id',
  targetKey: 'message_id',
});

// User <-> MessageAttachment (uploader)
User.hasMany(MessageAttachment, {
  as: 'uploadedAttachments',
  foreignKey: 'uploader_id',
  sourceKey: 'user_id',
  onDelete: 'CASCADE',
});
MessageAttachment.belongsTo(User, {
  as: 'uploader',
  foreignKey: 'uploader_id',
  targetKey: 'user_id',
});

// Message <-> MessageReaction
Message.hasMany(MessageReaction, {
  as: 'reactions',
  foreignKey: 'message_id',
  sourceKey: 'message_id',
  onDelete: 'CASCADE',
});
MessageReaction.belongsTo(Message, {
  as: 'message',
  foreignKey: 'message_id',
  targetKey: 'message_id',
});

// User <-> MessageReaction
User.hasMany(MessageReaction, {
  as: 'reactions',
  foreignKey: 'user_id',
  sourceKey: 'user_id',
  onDelete: 'CASCADE',
});
MessageReaction.belongsTo(User, {
  as: 'user',
  foreignKey: 'user_id',
  targetKey: 'user_id',
});

// Server <-> Room (Channels)
ServerModel.hasMany(Room, {
  as: 'channels',
  foreignKey: 'server_id',
  sourceKey: 'server_id',
  onDelete: 'CASCADE',
});
Room.belongsTo(ServerModel, {
  as: 'server',
  foreignKey: 'server_id',
  targetKey: 'server_id',
});

// Server <-> ServerMember
ServerModel.hasMany(ServerMember, {
  as: 'members',
  foreignKey: 'server_id',
  sourceKey: 'server_id',
  onDelete: 'CASCADE',
});
ServerMember.belongsTo(ServerModel, {
  as: 'server',
  foreignKey: 'server_id',
  targetKey: 'server_id',
});

// User <-> ServerMember
User.hasMany(ServerMember, {
  as: 'serverMemberships',
  foreignKey: 'user_id',
  sourceKey: 'user_id',
  onDelete: 'CASCADE',
});
ServerMember.belongsTo(User, {
  as: 'user',
  foreignKey: 'user_id',
  targetKey: 'user_id',
});

// Server <-> ServerInvite
ServerModel.hasMany(ServerInvite, {
  as: 'invites',
  foreignKey: 'server_id',
  sourceKey: 'server_id',
  onDelete: 'CASCADE',
});
ServerInvite.belongsTo(ServerModel, {
  as: 'server',
  foreignKey: 'server_id',
  targetKey: 'server_id',
});

// Server <-> ServerCategory
ServerModel.hasMany(ServerCategory, {
  as: 'categories',
  foreignKey: 'server_id',
  sourceKey: 'server_id',
  onDelete: 'CASCADE',
});
ServerCategory.belongsTo(ServerModel, {
  as: 'server',
  foreignKey: 'server_id',
  targetKey: 'server_id',
});

// ServerCategory <-> Room (Channels)
ServerCategory.hasMany(Room, {
  as: 'channels',
  foreignKey: 'category_id',
  sourceKey: 'category_id',
  onDelete: 'SET NULL',
});
Room.belongsTo(ServerCategory, {
  as: 'category',
  foreignKey: 'category_id',
  targetKey: 'category_id',
});

// Server <-> ServerRole
ServerModel.hasMany(ServerRole, {
  as: 'roles',
  foreignKey: 'server_id',
  sourceKey: 'server_id',
  onDelete: 'CASCADE',
});
ServerRole.belongsTo(ServerModel, {
  as: 'server',
  foreignKey: 'server_id',
  targetKey: 'server_id',
});

// ServerRole <-> ServerMemberRole
ServerRole.hasMany(ServerMemberRole, {
  as: 'memberAssignments',
  foreignKey: 'role_id',
  sourceKey: 'role_id',
  onDelete: 'CASCADE',
});
ServerMemberRole.belongsTo(ServerRole, {
  as: 'role',
  foreignKey: 'role_id',
  targetKey: 'role_id',
});

// Server <-> ServerBan
ServerModel.hasMany(ServerBan, {
  as: 'bans',
  foreignKey: 'server_id',
  sourceKey: 'server_id',
  onDelete: 'CASCADE',
});
ServerBan.belongsTo(ServerModel, {
  as: 'server',
  foreignKey: 'server_id',
  targetKey: 'server_id',
});

// Server <-> ServerAuditLog
ServerModel.hasMany(ServerAuditLog, {
  as: 'auditLogs',
  foreignKey: 'server_id',
  sourceKey: 'server_id',
  onDelete: 'CASCADE',
});
ServerAuditLog.belongsTo(ServerModel, {
  as: 'server',
  foreignKey: 'server_id',
  targetKey: 'server_id',
});

export {
  sequelize,
  User,
  Room,
  RoomMember,
  Message,
  MessageAttachment,
  MessageReaction,
  ServerModel,
  ServerMember,
  ServerInvite,
  ServerCategory,
  ServerRole,
  ServerMemberRole,
  ServerBan,
  ServerAuditLog,
};
