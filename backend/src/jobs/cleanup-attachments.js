import fs from 'node:fs/promises';
import path from 'node:path';
import { Op } from 'sequelize';
import { MessageAttachment } from '../models/index.js';
import { CHAT_UPLOAD_DIR } from '../middlewares/upload.js';

export async function cleanupOrphanAttachments(maxAgeHours = 24) {
    const cutoff = new Date(Date.now() - maxAgeHours * 60 * 60 * 1000);

    const orphans = await MessageAttachment.findAll({
        attributes: ['attachment_id', 'stored_name'],
        where: {
            message_id: null,
            created_date: { [Op.lt]: cutoff },
        },
        limit: 200,
    });

    if (orphans.length === 0) return 0;

    let removedCount = 0;
    for (const item of orphans) {
        const filePath = path.join(CHAT_UPLOAD_DIR, item.stored_name);
        await fs.unlink(filePath).catch(() => {}); // ข้ามถ้าไฟล์หายไปแล้ว
        await MessageAttachment.destroy({ where: { attachment_id: item.attachment_id } });
        removedCount += 1;
    }

    return removedCount;
}
