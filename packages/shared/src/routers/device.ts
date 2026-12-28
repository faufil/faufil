// Push-delivery device registry. The first
// slice of the Notification-delivery umbrella: it records *how to reach* a User's
// devices, and sends nothing itself — the Android/iOS transports build
// on top. A device registers itself on app launch (after the OS notification
// permission), refreshes on subsequent launches, and deregisters on logout. Rows
// are also pruned lazily by a transport that finds an address dead
// (`pruneDeviceAddress`), so a stale endpoint never accumulates.
//
// Everything is keyed on `address` (the UnifiedPush endpoint URL or APNs token),
// which is unique in the table: the same physical channel is one row regardless of
// how many times the app re-launches, and a channel that ends up in another User's
// hands migrates to them rather than pushing to a stale owner.

import { and, db, deviceRegistrations, eq, inArray } from '@faufil/db'
import {
	deregisterDeviceInputSchema,
	deviceChannelSchema,
	deviceRegistrationSchema,
	registerDeviceInputSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { activePushChannels } from '../push/transports'
import { protectedProcedure, router } from '../trpc'
import { upsertDevice } from './device-upsert'

// Drop the row for a dead push address — called by a transport provider when the
// channel reports the endpoint gone (APNs `410`, UnifiedPush endpoint `404/410`),
// so every transport reuses one prune path instead of each re-deriving the delete. Scoped
// to the address alone (not a User): a dead channel is dead for whoever owned it.
// Returns how many rows were removed (0 if it was already gone — idempotent).
export async function pruneDeviceAddress(address: string): Promise<number> {
	const removed = await db
		.delete(deviceRegistrations)
		.where(eq(deviceRegistrations.address, address))
		.returning({ id: deviceRegistrations.id })
	return removed.length
}

// The registered devices of a set of recipient Users, for the push
// dispatcher to fan a Notification out to. A read helper (not a procedure): dispatch is
// server-internal, keyed on the resolved recipients, never a client request. Returns every
// device across all the users (a User may register N devices); empty set → no query.
export async function listDevicesForUsers(
	userIds: string[],
): Promise<Array<typeof deviceRegistrations.$inferSelect>> {
	if (userIds.length === 0) return []
	return db.select().from(deviceRegistrations).where(inArray(deviceRegistrations.userId, userIds))
}

export const deviceRouter = router({
	// The channels this deployment can actually deliver on
	// (`activePushChannels`, the same env-gated set the dispatcher itself runs with). The
	// app must never register an address on a channel absent from this list: an FCM/APNs
	// token registered against a self-hosted instance with no such transport would just sit
	// there, dead on arrival.
	pushChannels: protectedProcedure
		.output(z.array(deviceChannelSchema))
		.query(() => activePushChannels()),

	// First registration — app launch, once the OS notification permission is granted.
	register: protectedProcedure
		.input(registerDeviceInputSchema)
		.output(deviceRegistrationSchema)
		.mutation(({ ctx, input }) => upsertDevice(ctx.session.user.id, input, ctx.origin)),

	// Subsequent launches — same idempotent upsert, keeps `lastSeenAt` fresh so a
	// long-dormant device can be told apart from a live one.
	refresh: protectedProcedure
		.input(registerDeviceInputSchema)
		.output(deviceRegistrationSchema)
		.mutation(({ ctx, input }) => upsertDevice(ctx.session.user.id, input, ctx.origin)),

	// Logout — remove this device's own row. Scoped to the caller so one User can
	// never deregister another's device by guessing its address. Returns how many
	// rows went (0 if the address wasn't the caller's or was already gone).
	deregister: protectedProcedure
		.input(deregisterDeviceInputSchema)
		.output(z.object({ removed: z.number() }))
		.mutation(async ({ ctx, input }) => {
			const removed = await db
				.delete(deviceRegistrations)
				.where(
					and(
						eq(deviceRegistrations.address, input.address),
						eq(deviceRegistrations.userId, ctx.session.user.id),
					),
				)
				.returning({ id: deviceRegistrations.id })
			return { removed: removed.length }
		}),
})
