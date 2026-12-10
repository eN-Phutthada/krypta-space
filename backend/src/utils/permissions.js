import { Op } from 'sequelize';
import {
  ADMIN_ROLE_PERMISSIONS,
  ALL_PERMISSION_VALUES,
  DEFAULT_EVERYONE_PERMISSIONS,
  PERMISSIONS,
} from '../constants/permissions.js';
import { ServerMember, ServerMemberRole, ServerRole } from '../models/index.js';

export function hasPermission(permSet, permission) {
  if (!permSet) return false;
  return permSet.has(PERMISSIONS.ADMINISTRATOR) || permSet.has(permission);
}

/**
 * Resolve effective permissions and highest role position for a user in a server.
 */
export async function resolveMemberPermissions(serverId, userId, { transaction } = {}) {
  const membership = await ServerMember.findOne({
    where: {
      server_id: serverId,
      user_id: userId,
      visible_flags: true,
    },
    transaction,
  });

  if (!membership) {
    return {
      membership: null,
      permissions: new Set(),
      highestPosition: -1,
      roleIds: [],
    };
  }

  if (membership.role === 'OWNER') {
    return {
      membership,
      permissions: new Set(ALL_PERMISSION_VALUES),
      highestPosition: Number.MAX_SAFE_INTEGER,
      roleIds: [],
    };
  }

  const [defaultRole, assignments] = await Promise.all([
    ServerRole.findOne({
      where: { server_id: serverId, is_default: true, visible_flags: true },
      transaction,
    }),
    ServerMemberRole.findAll({
      attributes: ['role_id'],
      where: { server_id: serverId, user_id: userId },
      transaction,
    }),
  ]);

  const roleIds = assignments.map((a) => a.role_id);
  const assignedRoles =
    roleIds.length > 0
      ? await ServerRole.findAll({
          where: {
            server_id: serverId,
            role_id: { [Op.in]: roleIds },
            visible_flags: true,
          },
          transaction,
        })
      : [];

  const permSet = new Set(
    Array.isArray(defaultRole?.permissions)
      ? defaultRole.permissions
      : DEFAULT_EVERYONE_PERMISSIONS
  );

  let highestPosition = defaultRole ? defaultRole.position : 0;

  for (const role of assignedRoles) {
    if (role.position > highestPosition) {
      highestPosition = role.position;
    }
    if (Array.isArray(role.permissions)) {
      for (const p of role.permissions) {
        permSet.add(p);
      }
    }
  }

  // Backward compatibility for legacy ADMIN members
  if (membership.role === 'ADMIN') {
    for (const p of ADMIN_ROLE_PERMISSIONS) {
      permSet.add(p);
    }
  }

  return {
    membership,
    permissions: permSet,
    highestPosition,
    roleIds: assignedRoles.map((r) => r.role_id),
  };
}
