import { and, db, eq, isNull, operations, organizationTrackers, trackers } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import { getOrgRole } from './authorization'
import type { Context } from './trpc-context'

// The registry device `organizationTracker.bind` may link, checked before the
// new binding is written. Two rules on top of the Operation role the router already checked:
//
//   - the caller is Admin or Éditeur of the device's own Organization. Otherwise
//     NOT_FOUND, the same answer as a missing id, so another Organization's device
//     cannot be detected by guessing its internal id;
//   - at most one live binding per device (the one `reportByNode` resolves). A live
//     binding left on a CLOSED Operation is ended here, so the device moves on with no
//     extra gesture and its history keeps the first link with its end. Nothing ends it
//     at closure: a reopened Operation must find its device still linked. A live binding
//     on an Operation that is not closed is refused (CONFLICT): unbind it first.
export async function claimDeviceForBinding(
	session: NonNullable<Context['session']>,
	organizationTrackerId: string,
): Promise<typeof organizationTrackers.$inferSelect> {
	const [device] = await db
		.select()
		.from(organizationTrackers)
		.where(eq(organizationTrackers.id, organizationTrackerId))
	const role = device ? await getOrgRole(session, device.organizationId) : null
	if (!device || (role !== 'ADMIN' && role !== 'EDITOR')) {
		throw new TRPCError({ code: 'NOT_FOUND', message: 'Registry device not found' })
	}

	const live = await db
		.select({ id: trackers.id, operationStatus: operations.status })
		.from(trackers)
		.innerJoin(operations, eq(operations.id, trackers.operationId))
		.where(and(eq(trackers.organizationTrackerId, device.id), isNull(trackers.endedAt)))
	if (live.some((binding) => binding.operationStatus !== 'CLOSED')) {
		throw new TRPCError({
			code: 'CONFLICT',
			message: 'This device already has a live binding. Unbind it first.',
		})
	}
	for (const binding of live) {
		await db.update(trackers).set({ endedAt: new Date() }).where(eq(trackers.id, binding.id))
	}
	return device
}
