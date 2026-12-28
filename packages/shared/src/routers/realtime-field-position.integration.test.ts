import { and, assignments, db, eq, isNull, pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { type RealtimeEvent, emitAssetPositionUpdated, realtimeEventBus } from '../realtime-events'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { OWN_ORGANIZATION_TTL_MS } from './field-position-visibility'

// `subscribeField` used to run two queries per subscriber for every position:
// the caller's Organization and the Moyen's. The Moyen's now travels on the internal
// event, and the caller's is kept by the subscription until their own assignment
// changes, or 30 seconds at most.

afterEach(() => {
	vi.useRealTimers()
})

afterAll(async () => {
	await pool.end()
})

function emitPosition(operationId: string, assetId: string, organizationId: string): void {
	const now = new Date()
	emitAssetPositionUpdated(
		{
			assetId,
			operationId,
			lat: 45,
			lon: 5,
			accuracy: 10,
			heading: null,
			speed: null,
			lastCapturedAt: now,
			createdAt: now,
			updatedAt: now,
		},
		organizationId,
	)
}

// A marker that `subscribeField` always lets through: what arrives first, the position
// or the marker, says whether the position was delivered.
function emitMarker(operationId: string): void {
	realtimeEventBus.emit('event', { type: 'poi.deleted', operationId, id: crypto.randomUUID() })
}

async function nextPositionOrMarker(iterator: AsyncIterator<RealtimeEvent>) {
	for (let i = 0; i < 10; i++) {
		const { value } = await iterator.next()
		if (value?.type === 'asset.position.updated' || value?.type === 'poi.deleted') return value
	}
	throw new Error('no position nor marker after 10 events')
}

async function isDelivered(
	iterator: AsyncIterator<RealtimeEvent>,
	operationId: string,
	assetId: string,
	organizationId: string,
): Promise<boolean> {
	// Read first: the subscription starts listening on its first `next()`.
	const reading = nextPositionOrMarker(iterator)
	emitPosition(operationId, assetId, organizationId)
	emitMarker(operationId)
	if ((await reading).type === 'poi.deleted') return false
	await nextPositionOrMarker(iterator) // the marker behind it
	return true
}

async function assignedCrewMember() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const organization = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, organization.id)
	const caller = createCaller(ctx)
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	return { ctx, userId, caller, organization, operation, asset }
}

async function openField(caller: ReturnType<typeof createCaller>, operationId: string) {
	const subscription = await caller.realtime.subscribeField({ operationId })
	return subscription[Symbol.asyncIterator]()
}

async function queriesFor(subscriberCount: number): Promise<number> {
	const { caller, organization, operation, asset } = await assignedCrewMember()
	const iterators = await Promise.all(
		Array.from({ length: subscriberCount }, () => openField(caller, operation.id)),
	)
	// Each subscriber served once, so each has looked up its own Organization.
	const served = Promise.all(iterators.map((iterator) => nextPositionOrMarker(iterator)))
	emitPosition(operation.id, asset.id, organization.id)
	await served
	// Lets the fixtures' fire-and-forget Journal writes land before the measure.
	await new Promise((resolve) => setTimeout(resolve, 300))

	let count = 0
	const query = pool.query.bind(pool)
	const spy = vi.spyOn(pool, 'query').mockImplementation(((...args: Parameters<typeof query>) => {
		count++
		return query(...args)
	}) as typeof pool.query)
	try {
		const received = Promise.all(iterators.map((iterator) => nextPositionOrMarker(iterator)))
		emitPosition(operation.id, asset.id, organization.id)
		await received
	} finally {
		spy.mockRestore()
	}
	await Promise.all(iterators.map((iterator) => iterator.return?.()))
	return count
}

describe('realtime.subscribeField: cost of a position', () => {
	it('costs as many queries with 20 subscribers as with 1', async () => {
		const withOne = await queriesFor(1)
		const withTwenty = await queriesFor(20)
		expect(withTwenty).toBe(withOne)
	})

	it('stops delivering positions as soon as the crew member is unassigned', async () => {
		const { userId, caller, organization, operation, asset } = await assignedCrewMember()
		const iterator = await openField(caller, operation.id)
		expect(await isDelivered(iterator, operation.id, asset.id, organization.id)).toBe(true)

		await caller.assignment.unassign({ operationId: operation.id, userId })
		expect(await isDelivered(iterator, operation.id, asset.id, organization.id)).toBe(false)
		await iterator.return?.()
	})

	it('switches Organization on the next event after a reassignment', async () => {
		const { ctx, userId, caller, organization, operation, asset } = await assignedCrewMember()
		const otherOrganization = await createParticipatingOrganizationAs(ctx, operation.id)
		const otherAsset = await caller.asset.create({
			name: 'Other Organization Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: otherOrganization.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const iterator = await openField(caller, operation.id)
		expect(await isDelivered(iterator, operation.id, asset.id, organization.id)).toBe(true)
		expect(await isDelivered(iterator, operation.id, otherAsset.id, otherOrganization.id)).toBe(
			false,
		)

		await caller.assignment.assign({ operationId: operation.id, userId, assetId: otherAsset.id })
		expect(await isDelivered(iterator, operation.id, otherAsset.id, otherOrganization.id)).toBe(
			true,
		)
		expect(await isDelivered(iterator, operation.id, asset.id, organization.id)).toBe(false)
		await iterator.return?.()
	})

	it('drops an assignment ended without any event within 30 seconds', async () => {
		const { userId, caller, organization, operation, asset } = await assignedCrewMember()
		const iterator = await openField(caller, operation.id)
		vi.useFakeTimers({ toFake: ['Date'] })
		expect(await isDelivered(iterator, operation.id, asset.id, organization.id)).toBe(true)

		// What a deleted account or Organization leaves behind: no `assignment.changed`.
		await db
			.update(assignments)
			.set({ endedAt: new Date() })
			.where(
				and(
					eq(assignments.operationId, operation.id),
					eq(assignments.userId, userId),
					isNull(assignments.endedAt),
				),
			)
		vi.setSystemTime(Date.now() + OWN_ORGANIZATION_TTL_MS - 1_000)
		expect(await isDelivered(iterator, operation.id, asset.id, organization.id)).toBe(true)
		vi.setSystemTime(Date.now() + 1_000)
		expect(await isDelivered(iterator, operation.id, asset.id, organization.id)).toBe(false)
		await iterator.return?.()
	})

	it('sends both apps the position without its Organization', async () => {
		const { caller, organization, operation, asset } = await assignedCrewMember()
		const field = await openField(caller, operation.id)
		const pc = (await caller.realtime.subscribe({ operationId: operation.id }))[
			Symbol.asyncIterator
		]()
		const received = [field, pc].map((iterator) => nextPositionOrMarker(iterator))
		emitPosition(operation.id, asset.id, organization.id)
		for (const [index, iterator] of [field, pc].entries()) {
			const event = await received[index]
			expect(event).not.toHaveProperty('organizationId')
			expect(event).toMatchObject({ type: 'asset.position.updated', assetId: asset.id })
			await iterator.return?.()
		}
	})
})
