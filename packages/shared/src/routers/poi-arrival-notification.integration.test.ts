// Who the arrival push reaches, and which readings of a batch can
// produce the arrival. Drives `recomputeAssetPosition` directly (same precedent as
// poi-assignment-routing.integration.test.ts) rather than a real MQTT publish.
import { db, eq, operationMembers, poiAssignments, pool, positions } from '@faufil/db'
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

afterAll(async () => {
	await pool.end()
})

// ~220 m north of the POI: outside the 50 m radius.
const FAR = { lat: 48.852, lon: 2.35 }

type Reading = { lat: number; lon: number; capturedAt: Date }

// Persists the batch (as the MQTT ingestion does) and recomputes with it.
async function recomputeWithBatch(
	setup: { operation: { id: string }; asset: { id: string }; userId: string },
	readings: Reading[],
) {
	await db.insert(positions).values(
		readings.map((r) => ({
			id: crypto.randomUUID(),
			operationId: setup.operation.id,
			assetId: setup.asset.id,
			userId: setup.userId,
			trackerId: null,
			lat: r.lat,
			lon: r.lon,
			accuracy: 10,
			heading: null,
			speed: null,
			batteryLevel: null,
			capturedAt: r.capturedAt,
		})),
	)
	await recomputeAssetPosition(setup.asset.id, setup.operation.id, {
		batch: {
			emitterUserId: setup.userId,
			emitterTrackerId: null,
			readings: readings.map((r) => reading(r, r.capturedAt)),
		},
	})
}

async function dispatchRow(id: string) {
	const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, id))
	return row
}

describe('arrival push audience', () => {
	it('pushes a server-detected arrival to a crew of one, the reading author, once and without a recall', async () => {
		const setup = await soloCrewDispatch()
		const transport = recordingTransport()

		await withDispatcher(transport, async () => {
			await recomputeWithBatch(setup, [{ ...POI, capturedAt: new Date() }])
			await waitFor(async () =>
				codesPushedTo(transport.calls, setup.address).includes('POI_ASSIGNMENT_ARRIVED')
					? true
					: undefined,
			)
			await new Promise((resolve) => setTimeout(resolve, 300))
		})

		expect(codesPushedTo(transport.calls, setup.address)).toEqual(['POI_ASSIGNMENT_ARRIVED'])
		const arrival = transport.calls.find((call) => call.payload.code === 'POI_ASSIGNMENT_ARRIVED')
		expect(arrival?.payload.collapseKey).toBe(`poi-arrival:${setup.dispatch.id}`)
	})

	it("pushes an arrival the phone detected to that phone's own user", async () => {
		const setup = await soloCrewDispatch()
		const transport = recordingTransport()

		await withDispatcher(transport, async () => {
			await createCaller(setup.ctx).poiAssignment.markArrived({
				id: setup.dispatch.id,
				detected: true,
			})
			await waitFor(async () => (transport.calls.length > 0 ? true : undefined))
			await new Promise((resolve) => setTimeout(resolve, 300))
		})

		expect(codesPushedTo(transport.calls, setup.address)).toEqual(['POI_ASSIGNMENT_ARRIVED'])
	})

	it('pushes a "Je suis arrivé" press to the other crew members, not to the one who pressed', async () => {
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
			await createCaller(setup.ctx).poiAssignment.markArrived({ id: setup.dispatch.id })
			await waitFor(async () =>
				codesPushedTo(transport.calls, mateAddress).includes('POI_ASSIGNMENT_ARRIVED')
					? true
					: undefined,
			)
			await new Promise((resolve) => setTimeout(resolve, 300))
		})

		expect(codesPushedTo(transport.calls, mateAddress)).toEqual(['POI_ASSIGNMENT_ARRIVED'])
		expect(codesPushedTo(transport.calls, setup.address)).toEqual([])
	})
})

describe('arrival inside a batch of readings', () => {
	it('arrives on a reading in the middle of the batch, dated by that reading', async () => {
		const setup = await soloCrewDispatch()
		const start = (await dispatchRow(setup.dispatch.id))?.startedAt ?? new Date()
		const passedAt = new Date(start.getTime() + 60_000)

		await recomputeWithBatch(setup, [
			{ ...FAR, capturedAt: new Date(start.getTime() + 30_000) },
			{ ...POI, capturedAt: passedAt },
			{ ...FAR, capturedAt: new Date(start.getTime() + 90_000) },
		])

		const row = await waitFor(async () => {
			const current = await dispatchRow(setup.dispatch.id)
			return current?.endedAt ? current : undefined
		})
		expect(row.arrivedAt?.toISOString()).toBe(passedAt.toISOString())
	})

	it('ignores a reading inside the radius captured before the dispatch started', async () => {
		const setup = await soloCrewDispatch()
		const start = (await dispatchRow(setup.dispatch.id))?.startedAt ?? new Date()

		await recomputeWithBatch(setup, [
			{ ...POI, capturedAt: new Date(start.getTime() - 60_000) },
			{ ...FAR, capturedAt: new Date(start.getTime() + 60_000) },
		])
		// The check is fire-and-forget off the recompute: give it time to land.
		await new Promise((resolve) => setTimeout(resolve, 500))

		const row = await dispatchRow(setup.dispatch.id)
		expect(row?.arrivedAt).toBeNull()
		expect(row?.endedAt).toBeNull()
	})
})
