import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';

export const RoomMember = sequelize.define(
    'RoomMember',
    {
        member_id: {
            type: DataTypes.UUID,
            primaryKey: true,
            defaultValue: Sequelize.literal('uuidv7()')
        },
        room_id: {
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
            defaultValue: 'MEMBER' // OWNER | MEMBER
        },
        last_read_message_id: {
            type: DataTypes.UUID,
            allowNull: true,
        },
        last_read_at: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        created_date: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW
        },
        visible_flags: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true
        },
    }, {
    schema: DB_SCHEMA.CHAT,
    tableName: 'room_members',
    underscored: true,
    timestamps: false,
    indexes: [{
        unique: true,
        fields: ['room_id', 'user_id']
    }],
});