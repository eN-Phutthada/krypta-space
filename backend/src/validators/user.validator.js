import { z } from 'zod';
import { STATUS_FLAG } from '../constants/status.js';
import { RESERVED_USERNAMES, USERNAME_REGEX } from '../constants/username.js';

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'username must be at least 3 characters')
  .max(64, 'username must be at most 64 characters')
  .regex(
    USERNAME_REGEX,
    'username may only contain letters, numbers, dots, or underscores, and must start/end with a letter or number'
  )
  .refine((v) => !RESERVED_USERNAMES.has(v.toLowerCase()), {
    message: 'This username is reserved',
  });

const statusEnum = z.enum(Object.values(STATUS_FLAG));
const booleanQueryParam = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => v === 'true');

export const userIdParamsSchema = z.object({
  id: z.string().uuid('Invalid UUID format'),
});

export const createUserBodySchema = z.object({
  name: z.string().trim().min(1, 'name cannot be empty').max(120).optional(),
  username: usernameSchema,
  email: z.string().trim().email('Invalid email format').transform((v) => v.toLowerCase()),
  password: z.string().min(8, 'password must be at least 8 characters long'),
  created_by: z.string().uuid('Invalid created_by UUID format').nullable().optional(),
  status: statusEnum.optional(),
  visible_flags: z.boolean().optional(),
});

export const listUsersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  includeHidden: booleanQueryParam,
  status: statusEnum.optional(),
});

export const getUserQuerySchema = z.object({
  includeHidden: booleanQueryParam,
});

export const updateUserBodySchema = z
  .object({
    name: z.string().trim().min(1, 'name cannot be empty').max(120).optional(),
    username: usernameSchema.optional(),
    email: z.string().trim().email('Invalid email format').transform((v) => v.toLowerCase()).optional(),
    password: z.string().min(8, 'password must be at least 8 characters long').optional(),
    updated_by: z.string().uuid('Invalid updated_by UUID format').nullable().optional(),
    status: statusEnum.optional(),
    status_modifier_by: z.string().uuid('Invalid status_modifier_by UUID format').nullable().optional(),
    visible_flags: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.username !== undefined ||
      data.email !== undefined ||
      data.password !== undefined ||
      data.status !== undefined ||
      data.visible_flags !== undefined,
    { message: 'No valid fields provided for update' }
  );

export const deleteUserQuerySchema = z.object({
  hard: booleanQueryParam,
});

export const deleteUserBodySchema = z
  .object({
    deleted_by: z.string().uuid('Invalid deleted_by UUID format').nullable().optional(),
    status_modifier_by: z.string().uuid('Invalid status_modifier_by UUID format').nullable().optional(),
  })
  .optional()
  .default({});

export const restoreUserBodySchema = z
  .object({
    restored_by: z.string().uuid('Invalid restored_by UUID format').nullable().optional(),
  })
  .optional()
  .default({});

export const updateUserStatusBodySchema = z.object({
  status: z.enum([STATUS_FLAG.ACTIVE, STATUS_FLAG.INACTIVE, STATUS_FLAG.SUSPENDED]),
  status_modifier_by: z.string().uuid('Invalid status_modifier_by UUID format').nullable().optional(),
});

export const changePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, 'currentPassword is required'),
  newPassword: z.string().min(8, 'newPassword must be at least 8 characters long'),
  updated_by: z.string().uuid('Invalid updated_by UUID format').nullable().optional(),
}).refine(
  (data) => data.currentPassword !== data.newPassword, {
  message: 'newPassword must be different from currentPassword'
});

export const searchUsersQuerySchema = z.object({
  q: z.string().min(1, 'Search query is required').max(100),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

