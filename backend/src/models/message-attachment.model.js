import { DataTypes, Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DB_SCHEMA } from '../constants/schemas.js';
import { STATUS_FLAG } from '../constants/status.js';

export const MessageAttachment = sequelize.define(
    'MessageAttachment',
    {
        attachment_id: {
            type: DataTypes.UUID,
            primaryKey: true,
            defaultValue: Sequelize.literal('uuidv7()'),
        },
        message_id: {
            type: DataTypes.UUID,
            allowNull: true, // อัปโหลดไฟล์ก่อนได้ แล้วค่อยผูกตอนส่งข้อความ
        },
        room_id: {
            type: DataTypes.UUID,
            allowNull: false,
        },
        uploader_id: {
            type: DataTypes.UUID,
            allowNull: false,
        },
        original_name: {
            type: DataTypes.STRING(255),
            allowNull: false,
        },
        stored_name: {
            type: DataTypes.STRING(255),
            allowNull: false,
        },
        mime_type: {
            type: DataTypes.STRING(120),
            allowNull: false,
        },
        size_bytes: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        created_date: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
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
        tableName: 'message_attachments',
        underscored: true,
        timestamps: false,
        indexes: [{ fields: ['message_id'] }, { fields: ['room_id'] }],
    }
);