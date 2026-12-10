import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';
import { STATUS_FLAG } from '../constants/status.js';

export const User = sequelize.define(
  'User',
  {
    user_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      field: 'id',
      defaultValue: Sequelize.literal('uuidv7()'),
    },
    name: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    username: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    displayUsername: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'displayUsername',
    },
    username_changed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    email: {
      type: DataTypes.TEXT,
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    emailVerified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      field: 'emailVerified',
      defaultValue: false,
    },
    image: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_date: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'createdAt',
      defaultValue: DataTypes.NOW,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    updated_date: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updatedAt',
      defaultValue: DataTypes.NOW,
    },
    updated_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    status_modification_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    status_modifier_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    status: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: STATUS_FLAG.ACTIVE,
    },
    visible_flags: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
      defaultValue: true,
    },
    is_krypta_admin: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    schema: DB_SCHEMA.AUTH,
    tableName: 'user',
    underscored: false,
    timestamps: false,
    hooks: {
      beforeUpdate(instance) {
        instance.updated_date = new Date();
      },
    },
  }
);

export const USER_SAFE_ATTRIBUTES = [
  'user_id',
  'name',
  'username',
  'displayUsername',
  'username_changed_at',
  'email',
  'emailVerified',
  'image',
  'created_date',
  'created_by',
  'updated_date',
  'updated_by',
  'status_modification_date',
  'status_modifier_by',
  'status',
  'visible_flags',
  'is_krypta_admin',
];

User.prototype.toSafeJSON = function toSafeJSON() {
  return {
    user_id: this.user_id,
    name: this.name,
    username: this.username,
    displayUsername: this.displayUsername,
    username_changed_at: this.username_changed_at ?? null,
    email: this.email,
    emailVerified: this.emailVerified,
    avatar_url: this.image ?? null,
    created_date: this.created_date,
    created_by: this.created_by,
    updated_date: this.updated_date,
    updated_by: this.updated_by,
    status_modification_date: this.status_modification_date,
    status_modifier_by: this.status_modifier_by,
    status: this.status ?? STATUS_FLAG.ACTIVE,
    visible_flags: this.visible_flags ?? true,
    is_krypta_admin: Boolean(this.is_krypta_admin),
  };
};
