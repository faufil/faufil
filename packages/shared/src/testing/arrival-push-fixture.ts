// What the arrival push tests share: a recording push transport, a dispatcher
// attached for the duration of a run, and an Operation whose Moyen is dispatched to a POI.
import { notificationKeysOf } from '../push/collapse-keys'
import { createNotificationDispatcher, startNotificationDispatcher } from '../push/dispatcher'
import { resolveRecipients } from '../push/resolve-recipients'
import type { NotificationPayload, NotificationTransport } from '../push/transport'
import { listDevicesForUsers } from '../routers/device'
import type { Context } from '../trpc-context'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from './router-harness'

export const POI = { lat: 48.85, lon: 2.35 }

type Call = { address: string; payload: NotificationPayload }

export function recordingTransport(): NotificationTransport & { calls: Call[] } {
	const calls: Call[] = []
	return {
		channel: 'unifiedpush',
		calls,
		async deliver(address, payload) {
			calls.push({ address, payload })
			return 'delivered'
		},
	}
}

export async function withDispatcher(transport: NotificationTransport, run: () => Promise<void>) {
	const stop = startNotificationDispatcher(
		createNotificationDispatcher({
			transports: [transport],
			resolveRecipients,
			listDevices: (userIds) =>
				listDevicesForUsers(userIds).then((rows) =>
					rows.map((row) => ({ channel: row.channel, address: row.address })),
				),
			pruneAddress: async () => 0,
			keysOf: notificationKeysOf,
		}),
	)
	try {
		await run()
	} finally {
		stop()
	}
}

export async function registerDevice(ctx: Context): Promise<string> {
	const address = `https://ntfy.example.test/up/${crypto.randomUUID()}`
	await createCaller(ctx).device.register({ platform: 'android', channel: 'unifiedpush', address })
	return address
}

// An Operation whose Moyen has its creator alone aboard, dispatched to a POI.
export async function soloCrewDispatch() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	const poi = await caller.poi.create({
		operationId: operation.id,
		name: 'Poste',
		poiTypeId: await defaultPoiTypeId(ctx, operation.id),
		...POI,
	})
	const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
	const address = await registerDevice(ctx)
	// Let the setup's fire-and-forget Journal entries flush before a dispatcher attaches.
	await new Promise((resolve) => setTimeout(resolve, 300))
	// No `caller` in the result: its inferred tRPC type can't be named in a declaration.
	return { ctx, userId, org, operation, asset, dispatch, address }
}

export function reading(
	point: { lat: number; lon: number },
	capturedAt: Date,
): { lat: number; lon: number; capturedAt: Date; accuracy: number; heading: null; speed: null } {
	return { ...point, capturedAt, accuracy: 10, heading: null, speed: null }
}

export const codesPushedTo = (calls: Call[], address: string) =>
	calls.filter((call) => call.address === address).map((call) => call.payload.code)
