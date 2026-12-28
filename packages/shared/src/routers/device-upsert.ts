// `device.register` / `device.refresh` write path: the upsert by
// address, the UnifiedPush address check and the audit line of a takeover.
import { db, deviceRegistrations, eq, sql } from '@faufil/db'
import { generateId, type registerDeviceInputSchema, serverConfig } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import type { z } from 'zod'

import { insertReturning } from '../db-helpers'
import { logInstanceAuditEvent } from '../instance-audit'
import { OutgoingAddressRefusedError } from '../net/outgoing-address'
import { checkUnifiedPushAddress, normalizeAllowedHosts } from '../push/push-address'
import type { CallOrigin } from '../trpc-context'

// The instance audit action written when an address already held by
// one account is registered by another (two shifts sharing a phone, or a takeover).
export const DEVICE_ADDRESS_REASSIGNED_AUDIT_ACTION = 'device.addressReassigned'

// A UnifiedPush address is a URL chosen by the phone: refuse a
// private or local target (or plain http) unless its host is listed by the operator.
function assertPushAddressAllowed(input: z.infer<typeof registerDeviceInputSchema>): void {
	if (input.channel !== 'unifiedpush') return
	try {
		checkUnifiedPushAddress(
			input.address,
			normalizeAllowedHosts(serverConfig().unifiedPushAllowedHosts),
		)
	} catch (error) {
		if (!(error instanceof OutgoingAddressRefusedError)) throw error
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: error.message,
			cause: { code: 'PUSH_ADDRESS_REFUSED' },
		})
	}
}

// Upsert-by-address shared by `register` and `refresh`: they are the same
// idempotent write (the row is "(re)written on app launch"), differing
// only in intent. The conflict update reassigns ownership to the calling User (they
// physically hold the channel now) and bumps `lastSeenAt`; `createdAt` is left
// untouched so it keeps meaning "first seen".
//
// `.returning()` on the upsert — not a follow-up SELECT — so the row we hand back
// is exactly the one this statement wrote, atomically. Under a concurrent
// registration of the same address by another User (the ownership-migration case),
// a separate re-select could observe the row already migrated away and return a
// device that isn't the caller's; RETURNING can't.
export async function upsertDevice(
	userId: string,
	input: z.infer<typeof registerDeviceInputSchema>,
	origin: CallOrigin | undefined,
) {
	assertPushAddressAllowed(input)
	return db.transaction(async (tx) => {
		// Lock the current row so the previous owner read here is the one the
		// upsert replaces. (Two first registrations of a brand-new address racing each
		// other leave no row to lock; the loser's takeover then goes unaudited.)
		const [previous] = await tx
			.select({ userId: deviceRegistrations.userId })
			.from(deviceRegistrations)
			.where(eq(deviceRegistrations.address, input.address))
			.for('update')
		const device = await insertReturning(
			tx
				.insert(deviceRegistrations)
				.values({
					id: generateId(),
					userId,
					platform: input.platform,
					channel: input.channel,
					address: input.address,
					osVersion: input.osVersion ?? null,
					appVersion: input.appVersion ?? null,
					deviceModel: input.deviceModel ?? null,
					criticalGranted: input.criticalGranted ?? false,
				})
				.onConflictDoUpdate({
					target: deviceRegistrations.address,
					set: {
						userId,
						platform: input.platform,
						channel: input.channel,
						// COALESCE, not a plain overwrite. A client that sends nothing (an
						// App Terrain older than this ticket, or a read that degraded to null on a
						// missing native module — device-info.ts never throws, it returns nulls)
						// must leave what we already know intact. A blind `excluded` assignment
						// would let one launch of an old build wipe the Supervision page's data
						// back to "inconnu" for that device.
						osVersion: sql`coalesce(excluded.os_version, ${deviceRegistrations.osVersion})`,
						appVersion: sql`coalesce(excluded.app_version, ${deviceRegistrations.appVersion})`,
						deviceModel: sql`coalesce(excluded.device_model, ${deviceRegistrations.deviceModel})`,
						// Unlike the three above, `false` is a real answer (the user revoked it),
						// so it overwrites; only an absent key (an older build) leaves the row alone.
						...(input.criticalGranted === undefined
							? {}
							: { criticalGranted: input.criticalGranted }),
						lastSeenAt: sql`now()`,
					},
				})
				.returning(),
		)
		if (previous && previous.userId !== userId) {
			// The address itself is never written: it is enough to reach the phone.
			await logInstanceAuditEvent(
				{
					actorUserId: userId,
					origin,
					action: DEVICE_ADDRESS_REASSIGNED_AUDIT_ACTION,
					targetType: 'user',
					targetId: previous.userId,
					description: `Adresse de notification ${input.channel} reprise par un autre compte`,
					metadata: {
						previousUserId: previous.userId,
						newUserId: userId,
						channel: input.channel,
					},
				},
				tx,
			)
		}
		return device
	})
}
