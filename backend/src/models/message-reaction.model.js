import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';

export const MessageReaction = sequelize.define(
    'MessageReaction',
    {
        reaction_id: {
            type: DataTypes.UUID,
            primaryKey: true,
            defaultValue: Sequelize.literal('uuidv7()'),
        },
        message_id: {
            type: DataTypes.UUID,
            allowNull: false
        },
        user_id: {
            type: DataTypes.UUID,
            allowNull: false
        },
        emoji: {
            type: DataTypes.STRING(16),
            allowNull: false
        },
        created_date: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
        },
    },
    {
        schema: DB_SCHEMA.CHAT,
        tableName: 'message_reactions',
        underscored: true,
        timestamps: false,
        indexes: [{
            unique: true,
            fields: ['message_id', 'user_id', 'emoji']
        }],
    }
);