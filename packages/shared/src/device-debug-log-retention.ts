// Device debug-log retention — the 30-day purge. A debugging
// tool, not business history: past a month a technical trace explains nothing, so the
// row is deleted outright. It is exempt from the anonymization pipeline not by
// privilege but because it never lives long enough for anonymization to mean anything
// (the inverse of the audit registry's indefinite-retention reasoning).
//
// This is the pure delete — `now`/`retentionDays` are injectable so the purge is tested
// without waiting 30 days. Scheduling is external: there is no in-process scheduler in
// apps/api today (see apps/api/scripts/purge-device-debug-logs.ts and the PR notes).

import { db, deviceDebugLogs, lt } from '@faufil/db'

export const DEVICE_DEBUG_LOG_RETENTION_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

// Deletes every device debug-log row older than `retentionDays` relative to `now`, and
// returns how many were removed. A row exactly at the boundary is kept (`<`, not `<=`).
export async function purgeExpiredDeviceDebugLogs(
	now: Date = new Date(),
	retentionDays: number = DEVICE_DEBUG_LOG_RETENTION_DAYS,
): Promise<number> {
	const cutoff = new Date(now.getTime() - retentionDays * DAY_MS)
	const deleted = await db
		.delete(deviceDebugLogs)
		.where(lt(deviceDebugLogs.createdAt, cutoff))
		.returning({ id: deviceDebugLogs.id })
	return deleted.length
}
