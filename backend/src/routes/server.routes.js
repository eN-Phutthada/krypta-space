import { Router } from 'express';
import {
  banServerMember,
  createCategory,
  createChannel,
  createInvite,
  createRole,
  createServer,
  deleteCategory,
  deleteChannel,
  deleteRole,
  deleteServer,
  getInvitePreview,
  getServerDetail,
  joinByInvite,
  kickServerMember,
  leaveServer,
  listAuditLogs,
  listInvites,
  listMyServers,
  listServerBans,
  revokeInvite,
  timeoutServerMember,
  unbanServerMember,
  updateCategory,
  updateChannel,
  updateMemberRoles,
  updateRole,
  updateServer,
  updateServerMemberRole,
} from '../controllers/server.controller.js';
import { requireAuth } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  banMemberBodySchema,
  createCategoryBodySchema,
  createChannelBodySchema,
  createInviteBodySchema,
  createRoleBodySchema,
  createServerBodySchema,
  inviteCodeParamsSchema,
  listAuditLogsQuerySchema,
  serverCategoryParamsSchema,
  serverChannelParamsSchema,
  serverIdParamsSchema,
  serverInviteParamsSchema,
  serverMemberParamsSchema,
  serverRoleParamsSchema,
  timeoutMemberBodySchema,
  updateCategoryBodySchema,
  updateChannelBodySchema,
  updateMemberRolesBodySchema,
  updateRoleBodySchema,
  updateServerBodySchema,
  updateServerMemberRoleBodySchema,
} from '../validators/server.validator.js';

export const serverRouter = Router();

serverRouter.use(requireAuth);

// Invite routes placed before /:serverId
serverRouter.get('/invites/:code', validate({ params: inviteCodeParamsSchema }), getInvitePreview);
serverRouter.post('/invites/:code/join', validate({ params: inviteCodeParamsSchema }), joinByInvite);

// Server CRUD
serverRouter.post('/', validate({ body: createServerBodySchema }), createServer);
serverRouter.get('/', listMyServers);
serverRouter.get('/:serverId', validate({ params: serverIdParamsSchema }), getServerDetail);
serverRouter.patch(
  '/:serverId',
  validate({ params: serverIdParamsSchema, body: updateServerBodySchema }),
  updateServer
);
serverRouter.delete('/:serverId', validate({ params: serverIdParamsSchema }), deleteServer);

// Channels inside a Server
serverRouter.post(
  '/:serverId/channels',
  validate({ params: serverIdParamsSchema, body: createChannelBodySchema }),
  createChannel
);
serverRouter.patch(
  '/:serverId/channels/:roomId',
  validate({ params: serverChannelParamsSchema, body: updateChannelBodySchema }),
  updateChannel
);
serverRouter.delete(
  '/:serverId/channels/:roomId',
  validate({ params: serverChannelParamsSchema }),
  deleteChannel
);

// Categories inside a Server
serverRouter.post(
  '/:serverId/categories',
  validate({ params: serverIdParamsSchema, body: createCategoryBodySchema }),
  createCategory
);
serverRouter.patch(
  '/:serverId/categories/:categoryId',
  validate({ params: serverCategoryParamsSchema, body: updateCategoryBodySchema }),
  updateCategory
);
serverRouter.delete(
  '/:serverId/categories/:categoryId',
  validate({ params: serverCategoryParamsSchema }),
  deleteCategory
);

// Invites inside a Server
serverRouter.post(
  '/:serverId/invites',
  validate({ params: serverIdParamsSchema, body: createInviteBodySchema }),
  createInvite
);
serverRouter.get('/:serverId/invites', validate({ params: serverIdParamsSchema }), listInvites);
serverRouter.delete(
  '/:serverId/invites/:inviteId',
  validate({ params: serverInviteParamsSchema }),
  revokeInvite
);

// Server Members (place /members/me before /members/:userId)
serverRouter.delete('/:serverId/members/me', validate({ params: serverIdParamsSchema }), leaveServer);
serverRouter.delete(
  '/:serverId/members/:userId',
  validate({ params: serverMemberParamsSchema }),
  kickServerMember
);
serverRouter.patch(
  '/:serverId/members/:userId/role',
  validate({ params: serverMemberParamsSchema, body: updateServerMemberRoleBodySchema }),
  updateServerMemberRole
);
serverRouter.put(
  '/:serverId/members/:userId/roles',
  validate({ params: serverMemberParamsSchema, body: updateMemberRolesBodySchema }),
  updateMemberRoles
);

// Roles & Permissions inside a Server
serverRouter.post(
  '/:serverId/roles',
  validate({ params: serverIdParamsSchema, body: createRoleBodySchema }),
  createRole
);
serverRouter.patch(
  '/:serverId/roles/:roleId',
  validate({ params: serverRoleParamsSchema, body: updateRoleBodySchema }),
  updateRole
);
serverRouter.delete(
  '/:serverId/roles/:roleId',
  validate({ params: serverRoleParamsSchema }),
  deleteRole
);

// Moderation: Bans, Timeout & Audit Logs
serverRouter.get('/:serverId/bans', validate({ params: serverIdParamsSchema }), listServerBans);
serverRouter.post(
  '/:serverId/bans/:userId',
  validate({ params: serverMemberParamsSchema, body: banMemberBodySchema }),
  banServerMember
);
serverRouter.delete(
  '/:serverId/bans/:userId',
  validate({ params: serverMemberParamsSchema }),
  unbanServerMember
);
serverRouter.patch(
  '/:serverId/members/:userId/timeout',
  validate({ params: serverMemberParamsSchema, body: timeoutMemberBodySchema }),
  timeoutServerMember
);
serverRouter.get(
  '/:serverId/audit-logs',
  validate({ params: serverIdParamsSchema, query: listAuditLogsQuerySchema }),
  listAuditLogs
);
