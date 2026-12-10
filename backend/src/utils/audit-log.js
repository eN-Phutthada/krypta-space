import { ServerAuditLog } from '../models/index.js';

export async function recordAuditLog({
  serverId,
  actorId,
  action,
  targetId = null,
  targetType = null,
  reason = null,
  metadata = null,
  transaction = undefined,
}) {
  try {
    await ServerAuditLog.create(
      {
        server_id: serverId,
        actor_id: actorId,
        action,
        target_id: targetId,
        target_type: targetType,
        reason: reason ?? null,
        metadata: metadata ?? null,
      },
      { transaction }
    );
  } catch (err) {
    console.error('[AuditLog] Failed to record:', err?.message || err);
  }
}
