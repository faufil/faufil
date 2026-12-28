// An arrival a Tracker reading detects has no crew member behind it: its Journal
// entry is written without an author, and the push must still reach the whole crew.
import { db, operationMembers, pool, positions, trackers } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	POI,
	codesPushedTo,
	reading,
	recordingTransport,
	registerDevice,
	soloCrewDispatch,
	withDispatcher,
} from '../testing/arrival-push-fixture'
import { createCaller, signUpAndAuthenticate, waitFor } from '../testing/router-harness'

import { recomputeAssetPosition } from '../realtime'
import { logSystemEvent } from '../system-journal'

afterAll(async () => {
	await pool.end()
})

// Persists one Tracker reading on the POI (as the Tracker ingestion does) and recomputes.
async function recomputeWithTrackerReading(setup: {
	operation: { id: string }
	asset: { id: string }
}) {
	const trackerId = crypto.randomUUID()
	await db.insert(trackers).values({
		id: trackerId,
		operationId: setup.operation.id,
		kind: 'fake',
		label: 'Balise',
		secretHash: crypto.randomUUID(),
		assetId: setup.asset.id,
	})
	const capturedAt = new Date()
	await db.insert(positions).values({
		id: crypto.randomUUID(),
		operationId: setup.operation.id,
		assetId: setup.asset.id,
		userId: null,
		trackerId,
		...POI,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt,
	})
	await recomputeAssetPosition(setup.asset.id, setup.operation.id, {
		batch: {
			emitterUserId: null,
			emitterTrackerId: trackerId,
			readings: [reading(POI, capturedAt)],
		},
	})
}

describe('arrival detected from a Tracker reading', () => {
	it('pushes the arrival to every crew member, once each, without a recall', async () => {
		const setup = await soloCrewDispatch()
		const { userId: mateId, ctx: mateCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: setup.operation.id,
			userId: mateId,
			organizationId: setup.org.id,
			role: 'MEMBER',
		})
		await createCaller(setup.ctx).assignment.assign({
			operationId: setup.operation.id,
			userId: mateId,
			assetId: setup.asset.id,
		})
		const mateAddress = await registerDevice(mateCtx)
		await new Promise((resolve) => setTimeout(resolve, 300))
		const transport = recordingTransport()

		await withDispatcher(transport, async () => {
			await recomputeWithTrackerReading(setup)
			await waitFor(async () =>
				codesPushedTo(transport.calls, setup.address).includes('POI_ASSIGNMENT_ARRIVED') &&
				codesPushedTo(transport.calls, mateAddress).includes('POI_ASSIGNMENT_ARRIVED')
					? true
					: undefined,
			)
			await new Promise((resolve) => setTimeout(resolve, 300))
		})

		expect(codesPushedTo(transport.calls, setup.address)).toEqual(['POI_ASSIGNMENT_ARRIVED'])
		expect(codesPushedTo(transport.calls, mateAddress)).toEqual(['POI_ASSIGNMENT_ARRIVED'])
	})

	it('keeps an authorless entry that is not a detected fact silent', async () => {
		const setup = await soloCrewDispatch()
		const transport = recordingTransport()

		await withDispatcher(transport, async () => {
			// A code the crew is pushed for when it has an author.
			await logSystemEvent({
				operationId: setup.operation.id,
				actorId: null,
				code: 'ASSET_STATUS_CHANGED',
				description: 'Statut changé.',
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: setup.asset.id,
			})
			await new Promise((resolve) => setTimeout(resolve, 500))
		})

		expect(transport.calls).toEqual([])
	})
})
