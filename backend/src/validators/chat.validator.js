import { z } from 'zod';

export const roomIdParamsSchema = z.object({
  roomId: z.string().uuid('Invalid roomId UUID format'),
});

export const messageIdParamsSchema = z.object({
  messageId: z.string().uuid('Invalid messageId UUID format'),
});

export const attachmentIdParamsSchema = z.object({
  attachmentId: z.string().uuid('Invalid attachmentId UUID format'),
});

export const createRoomBodySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  is_group: z.boolean().default(false),
  member_ids: z.array(z.string().uuid()).min(1, 'At least 1 member_id is required'),
});

export const sendMessageBodySchema = z
  .object({
    content: z.string().trim().max(5000).optional(),
    reply_to_message_id: z.string().uuid('Invalid reply_to_message_id UUID').optional(),
    attachment_ids: z.array(z.string().uuid('Invalid attachment_id UUID')).max(5).optional(),
  })
  .refine(
    (data) => Boolean((data.content && data.content.length > 0) || (data.attachment_ids && data.attachment_ids.length > 0)),
    { message: 'Message content or attachment_ids is required' }
  );

export const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0),
  before: z.string().uuid('Invalid before message_id UUID format').optional(),
});

export const editMessageBodySchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(5000),
});

export const roomMemberParamsSchema = z.object({
  roomId: z.string().uuid('Invalid roomId UUID format'),
  userId: z.string().uuid('Invalid userId UUID format'),
});

export const updateRoomBodySchema = z.object({
  name: z.string().trim().min(1, 'Room name is required').max(120),
});

export const addRoomMembersBodySchema = z.object({
  member_ids: z.array(z.string().uuid()).min(1, 'At least 1 member_id is required'),
});

export const markRoomReadBodySchema = z
  .object({
    message_id: z.string().uuid('Invalid message_id UUID format').optional(),
  })
  .optional()
  .default({});

export const toggleReactionBodySchema = z.object({
  emoji: z.string().trim().min(1, 'emoji is required').max(16),
});