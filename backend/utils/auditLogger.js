import { AuditLog } from '../models/AuditLog.js';

export async function recordAuditLog({
  actor = null,
  action,
  resource,
  resourceId = '',
  result = 'success',
  metadata = {},
  ipAddress = '',
}) {
  try {
    await AuditLog.create({
      actorId: actor?._id || actor?.id || null,
      actorEmail: actor?.email || 'system',
      actorRole: actor?.role || 'system',
      action,
      resource,
      resourceId: String(resourceId || ''),
      result,
      metadata,
      ipAddress,
    });
  } catch (err) {
    console.error('[AuditLog] Failed to persist audit entry:', err.message);
  }
}
