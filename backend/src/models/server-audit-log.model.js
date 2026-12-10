import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';

export const ServerAuditLog = sequelize.define(
  'ServerAuditLog',
  {
    log_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: Sequelize.literal('uuidv7()'),
    },
    server_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    actor_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    action: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    target_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    target_type: {
      type: DataTypes.STRING(32),
      allowNull: true,
    },
    reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    created_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    schema: DB_SCHEMA.CHAT,
    tableName: 'server_audit_logs',
    underscored: true,
    timestamps: false,
  }
);
