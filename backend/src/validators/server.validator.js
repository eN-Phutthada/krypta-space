import { z } from 'zod';

export const serverIdParamsSchema = z.object({
  serverId: z.string().uuid('Invalid serverId UUID'),
});

export const inviteCodeParamsSchema = z.object({
  code: z.string().trim().min(4).max(16),
});

export const serverChannelParamsSchema = z.object({
  serverId: z.string().uuid('Invalid serverId UUID'),
  roomId: z.string().uuid('Invalid roomId UUID'),
});

export const serverInviteParamsSchema = z.object({
  serverId: z.string().uuid('Invalid serverId UUID'),
  inviteId: z.string().uuid('Invalid inviteId UUID'),
});

export const serverMemberParamsSchema = z.object({
  serverId: z.string().uuid('Invalid serverId UUID'),
  userId: z.string().uuid('Invalid userId UUID'),
});

export const createServerBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
});

export const updateServerBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
});

export const createChannelBodySchema = z.object({
  name: z.string().trim().min(1).max(100),
  channel_type: z.enum(['TEXT', 'VOICE']).default('TEXT'),
});

export const updateChannelBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine((data) => data.name !== undefined || data.position !== undefined, {
    message: 'No valid fields provided for channel update',
  });

export const createInviteBodySchema = z
  .object({
    max_uses: z.number().int().min(1).max(1000).nullable().optional(),
    expires_in_hours: z.number().int().min(1).max(720).nullable().optional(),
  })
  .optional()
  .default({});

export const updateServerMemberRoleBodySchema = z.object({
  role: z.enum(['ADMIN', 'MEMBER']),
});
