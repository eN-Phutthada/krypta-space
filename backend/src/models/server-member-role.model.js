import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';

export const ServerMemberRole = sequelize.define(
  'ServerMemberRole',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: Sequelize.literal('uuidv7()'),
    },
    server_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    role_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    assigned_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    schema: DB_SCHEMA.CHAT,
    tableName: 'server_member_roles',
    underscored: true,
    timestamps: false,
    indexes: [
      {
        unique: true,
        fields: ['server_id', 'user_id', 'role_id'],
      },
    ],
  }
);
