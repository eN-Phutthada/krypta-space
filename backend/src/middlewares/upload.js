import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { generateUuidV7 } from '../utils/uuid.js';

export const CHAT_UPLOAD_DIR = path.resolve('storage/chat');
fs.mkdirSync(CHAT_UPLOAD_DIR, { recursive: true });

export const AVATAR_UPLOAD_DIR = path.resolve('storage/avatars');
fs.mkdirSync(AVATAR_UPLOAD_DIR, { recursive: true });

const ALLOWED_MIMES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
]);

export const uploadChatFile = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, CHAT_UPLOAD_DIR),
        filename: (_req, file, cb) => {
            const ext = path.extname(file.originalname).toLowerCase();
            cb(null, `${generateUuidV7()}${ext}`);
        },
    }),
    limits: {
        fileSize: 10 * 1024 * 1024 // 10 MB
    },
    fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIMES.has(file.mimetype)) {
            const err = new Error('Unsupported file type');
            err.statusCode = 400;
            return cb(err);
        }
        cb(null, true);
    },
});

const AVATAR_MIMES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
]);

export const uploadAvatar = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, AVATAR_UPLOAD_DIR),
        filename: (_req, file, cb) => {
            const ext = path.extname(file.originalname).toLowerCase();
            cb(null, `${generateUuidV7()}${ext}`);
        },
    }),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
    },
    fileFilter: (_req, file, cb) => {
        if (!AVATAR_MIMES.has(file.mimetype)) {
            const err = new Error('Only JPEG, PNG, WEBP, or GIF images are allowed');
            err.statusCode = 400;
            return cb(err);
        }
        cb(null, true);
    },
});