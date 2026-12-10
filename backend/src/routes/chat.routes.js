import { Router } from 'express';
import {
    createRoom,
    listMessages,
    listMyRooms,
    sendMessage,
    editMessage,
    deleteMessage,
    getRoomDetail,
    updateRoom,
    deleteRoom,
    addRoomMembers,
    removeRoomMember,
    markRoomAsRead,
    getPresence,
    uploadAttachment,
    downloadAttachment,
    toggleMessageReaction,
} from '../controllers/chat.controller.js';
import { requireAuth } from '../middlewares/auth.js';
import { uploadChatFile } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import {
    attachmentIdParamsSchema,
    createRoomBodySchema,
    listMessagesQuerySchema,
    messageIdParamsSchema,
    roomIdParamsSchema,
    sendMessageBodySchema,
    editMessageBodySchema,
    roomMemberParamsSchema,
    updateRoomBodySchema,
    addRoomMembersBodySchema,
    markRoomReadBodySchema,
    toggleReactionBodySchema,
} from '../validators/chat.validator.js';

export const chatRouter = Router();

chatRouter.use(requireAuth);

chatRouter.post('/rooms', validate({
    body: createRoomBodySchema
}), createRoom);

chatRouter.get('/rooms', listMyRooms);

chatRouter.post(
    '/rooms/:roomId/messages',
    validate({
        params: roomIdParamsSchema,
        body: sendMessageBodySchema
    }),
    sendMessage
);

chatRouter.get(
    '/rooms/:roomId/messages',
    validate({
        params: roomIdParamsSchema,
        query: listMessagesQuerySchema
    }),
    listMessages
);

chatRouter.patch(
    '/message/:messageId',
    validate({
        params: messageIdParamsSchema,
        body: editMessageBodySchema,
    }), editMessage
);

chatRouter.delete(
    '/message/:messageId',
    validate({
        params: messageIdParamsSchema,
    }), deleteMessage
);

chatRouter.get('/rooms/:roomId', validate({
    params: roomIdParamsSchema
}), getRoomDetail);

chatRouter.patch(
    '/rooms/:roomId',
    validate({ params: roomIdParamsSchema, body: updateRoomBodySchema }),
    updateRoom
);

chatRouter.delete('/rooms/:roomId', validate({
    params: roomIdParamsSchema
}), deleteRoom);

chatRouter.post(
    '/rooms/:roomId/members',
    validate({
        params: roomIdParamsSchema, body: addRoomMembersBodySchema
    }),
    addRoomMembers
);

chatRouter.delete(
    '/rooms/:roomId/members/:userId',
    validate({
        params: roomMemberParamsSchema
    }),
    removeRoomMember
);

chatRouter.patch(
    '/rooms/:roomId/read',
    validate({
        params: roomIdParamsSchema, body: markRoomReadBodySchema
    }),
    markRoomAsRead
);

chatRouter.get('/presence', getPresence);

chatRouter.post(
    '/rooms/:roomId/attachments',
    validate({
        params: roomIdParamsSchema
    }),
    uploadChatFile.single('file'),
    uploadAttachment
);

chatRouter.get(
    '/attachments/:attachmentId',
    validate({
        params: attachmentIdParamsSchema
    }),
    downloadAttachment
);

chatRouter.post(
    '/message/:messageId/reactions',
    validate({
        params: messageIdParamsSchema,
        body: toggleReactionBodySchema
    }), toggleMessageReaction
);
