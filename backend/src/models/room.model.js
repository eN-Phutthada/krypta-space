import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';
import { STATUS_FLAG } from '../constants/status.js';

export const Room = sequelize.define(
    'Room',
    {
        room_id: {
            type: DataTypes.UUID,
            primaryKey: true,
            defaultValue: Sequelize.literal('uuidv7()')
        },
        name: {
            type: DataTypes.STRING(120),
            allowNull: true
        },
        is_group: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false
        },
        server_id: {
            type: DataTypes.UUID,
            allowNull: true
        },
        category_id: {
            type: DataTypes.UUID,
            allowNull: true,
        },
        channel_type: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'TEXT'
        },
        position: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0
        },
        created_date: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW
        },
        created_by: {
            type: DataTypes.UUID,
            allowNull: true
        },
        updated_date: {
            type: DataTypes.DATE,
            allowNull: true
        },
        updated_by: {
            type: DataTypes.UUID,
            allowNull: true
        },
        status: {
            type: DataTypes.TEXT,
            allowNull: false,
            defaultValue: STATUS_FLAG.ACTIVE
        },
        visible_flags: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true
        },
    }, {
    schema: DB_SCHEMA.CHAT,
    tableName: 'rooms',
    underscored: true,
    timestamps: false,
});