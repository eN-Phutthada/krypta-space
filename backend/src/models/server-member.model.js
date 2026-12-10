import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';

export const ServerMember = sequelize.define(
    'ServerMember',
    {
        server_member_id: {
            type: DataTypes.UUID,
            primaryKey: true,
            defaultValue: Sequelize.literal('uuidv7()')
        },

        server_id: {
            type: DataTypes.UUID,
            allowNull: false
        },

        user_id: {
            type: DataTypes.UUID,
            allowNull: false
        },

        role: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'MEMBER' // OWNER | ADMIN | MEMBER
        },

        joined_date: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW
        },

        timeout_until: {
            type: DataTypes.DATE,
            allowNull: true
        },

        visible_flags: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true
        },
    },
    {
        schema: DB_SCHEMA.CHAT,
        tableName: 'server_members',
        underscored: true,
        timestamps: false,
        indexes: [{
            unique: true,
            fields: ['server_id', 'user_id']
        }],
    }
);