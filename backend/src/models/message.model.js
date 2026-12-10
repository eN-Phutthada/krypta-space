import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';
import { STATUS_FLAG } from '../constants/status.js';

const PGCRYPTO_KEY = process.env.PGCRYPTO_KEY || 'dev-pgcrypto-secret-key-change-me';

export const Message = sequelize.define(
  'Message',
  {
    message_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: Sequelize.literal('uuidv7()'),
    },
    room_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    sender_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    reply_to_message_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    content: {
      type: DataTypes.BLOB, // PostgreSQL BYTEA
      allowNull: true,
    },
    created_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    updated_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    updated_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    status: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: STATUS_FLAG.ACTIVE,
    },
    visible_flags: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    schema: DB_SCHEMA.CHAT,
    tableName: 'messages',
    underscored: true,
    timestamps: false,
    indexes: [{ fields: ['room_id', 'message_id'] }],
  }
);

export function encryptContentExpr(plainText) {
  return Sequelize.fn('pgp_sym_encrypt', plainText, PGCRYPTO_KEY);
}

export function getMessageSafeAttributes(tableAlias = 'Message') {
  return [
    'message_id',
    'room_id',
    'sender_id',
    'reply_to_message_id',
    [Sequelize.fn('pgp_sym_decrypt', Sequelize.col(`${tableAlias}.content`), PGCRYPTO_KEY), 'content'],
    'created_date',
    'updated_date',
    'status',
    'visible_flags',
  ];
}

export const MESSAGE_SAFE_ATTRIBUTES = getMessageSafeAttributes('Message');
