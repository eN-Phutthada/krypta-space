import { z } from 'zod';
import { ALL_PERMISSION_VALUES } from '../constants/permissions.js';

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
  category_id: z.string().uuid('Invalid category_id UUID').nullable().optional(),
});

export const updateChannelBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    position: z.number().int().min(0).optional(),
    category_id: z.string().uuid('Invalid category_id UUID').nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.position !== undefined ||
      data.category_id !== undefined,
    {
      message: 'No valid fields provided for channel update',
    }
  );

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

export const serverCategoryParamsSchema = z.object({
  serverId: z.string().uuid('Invalid serverId UUID'),
  categoryId: z.string().uuid('Invalid categoryId UUID'),
});

export const createCategoryBodySchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export const updateCategoryBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine((data) => data.name !== undefined || data.position !== undefined, {
    message: 'No valid fields provided for category update',
  });

const permissionKeySchema = z.enum(ALL_PERMISSION_VALUES);

export const serverRoleParamsSchema = z.object({
  serverId: z.string().uuid('Invalid serverId UUID'),
  roleId: z.string().uuid('Invalid roleId UUID'),
});

export const createRoleBodySchema = z.object({
  name: z.string().trim().min(1).max(64),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code like #5865F2')
    .nullable()
    .optional(),
  permissions: z.array(permissionKeySchema).default([]),
});

export const updateRoleBodySchema = z
  .object({
    name: z.string().trim().min(1).max(64).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code like #5865F2')
      .nullable()
      .optional(),
    position: z.number().int().min(0).optional(),
    permissions: z.array(permissionKeySchema).optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.color !== undefined ||
      data.position !== undefined ||
      data.permissions !== undefined,
    { message: 'No valid fields provided for role update' }
  );

export const updateMemberRolesBodySchema = z.object({
  role_ids: z.array(z.string().uuid('Invalid roleId UUID')).max(50),
});

export const banMemberBodySchema = z
  .object({
    reason: z.string().trim().max(500).nullable().optional(),
  })
  .optional()
  .default({});

export const timeoutMemberBodySchema = z.object({
  duration_minutes: z.number().int().min(0).max(40320),
  reason: z.string().trim().max(500).nullable().optional(),
});

export const listAuditLogsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});