import { db, eq, pool, positions, trackers } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { resolveAssetPauseIntervals } from '../position-report'
import { mqttClient } from '../realtime'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import { hashTrackerSecret } from '../tracker-secret'
import type { Context } from '../trpc-context'

// The four reception defects found while studying third-party hardware: an
// ended binding still fed its former Moyen, Pause did not apply to trackers, `bind`
// ignored the device's Organization, and a closed Operation left the device stuck.

afterAll(async () => {
	await pool.end()
})

async function positionsOf(assetId: string) {
	return db.select().from(positions).where(eq(positions.assetId, assetId))
}

async function createDevice(ctx: Context, organizationId: string) {
	return createCaller(ctx).organizationTracker.create({
		organizationId,
		nodeId: `!${crypto.randomUUID().slice(0, 8)}`,
		mode: 'private',
		label: 'Balise',
	})
}

async function pauseAsset(ctx: Context, operationId: string, assetId: string) {
	const caller = createCaller(ctx)
	const statuses = await caller.assetStatus.list({ operationId })
	const unavailable = statuses.find((s) => s.code === 'unavailable')
	if (!unavailable) throw new Error('unavailable status not seeded')
	await caller.asset.update({ id: assetId, statusId: unavailable.id })
}

// The Journal entry opening the Pause is written just after the status change.
async function journalPause(assetId: string) {
	await waitFor(async () => {
		const intervals = await resolveAssetPauseIntervals(assetId)
		return intervals.some((interval) => interval.end === null) ? true : undefined
	})
}

const reading = (capturedAt: Date) => ({ lat: 48.85, lon: 2.35, capturedAt })
// The Pause starts at the Journal's instant (Postgres clock), which can run tens of
// milliseconds ahead of Node's: a reading "during" it is taken a second later.
const duringPause = () => new Date(Date.now() + 1000)

describe('tracker reception after unbind', () => {
	it('answers NOT_FOUND and records nothing once the device is unbound', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const device = await createDevice(ctx, org.id)
		const { trackerId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: operation.id,
			assetId: asset.id,
		})
		await caller.organizationTracker.unbind({ trackerId })

		await expect(
			caller.tracker.reportByNode({ nodeId: device.nodeId, ...reading(new Date()) }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		expect(await positionsOf(asset.id)).toHaveLength(0)
	})

	it('feeds only the new Moyen after unbind then bind to another one', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const first = await openedOperationWithAssetAs(ctx, org.id)
		const second = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const device = await createDevice(ctx, org.id)
		const { trackerId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: first.operation.id,
			assetId: first.asset.id,
		})
		await caller.organizationTracker.unbind({ trackerId })
		await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: second.operation.id,
			assetId: second.asset.id,
		})

		await caller.tracker.reportByNode({ nodeId: device.nodeId, ...reading(new Date()) })
		expect(await positionsOf(first.asset.id)).toHaveLength(0)
		expect(await positionsOf(second.asset.id)).toHaveLength(1)
	})
})

describe('tracker reception during a Pause', () => {
	it('drops a nodeId reading captured during the Pause and keeps one captured before it', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const device = await createDevice(ctx, org.id)
		await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: operation.id,
			assetId: asset.id,
		})
		const beforePause = new Date(Date.now() - 60_000)
		await pauseAsset(ctx, operation.id, asset.id)

		await caller.tracker.reportByNode({ nodeId: device.nodeId, ...reading(duringPause()) })
		expect(await positionsOf(asset.id)).toHaveLength(0)

		await journalPause(asset.id)
		await caller.tracker.reportByNodeBatch({
			reports: [
				{ nodeId: device.nodeId, ...reading(duringPause()) },
				{ nodeId: device.nodeId, ...reading(beforePause) },
			],
		})
		const stored = await positionsOf(asset.id)
		expect(stored.map((p) => p.capturedAt.getTime())).toEqual([beforePause.getTime()])
	})

	it('drops a secret reading captured during the Pause without an error', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const secret = crypto.randomUUID()
		const trackerId = crypto.randomUUID()
		await db.insert(trackers).values({
			id: trackerId,
			operationId: operation.id,
			kind: 'fake',
			label: 'Faux moyen',
			secretHash: hashTrackerSecret(secret),
			assetId: asset.id,
		})
		const device = createCaller({
			session: null,
			headers: new Headers({ 'x-tracker-secret': secret }),
		})
		const beforePause = new Date(Date.now() - 60_000)
		await pauseAsset(ctx, operation.id, asset.id)

		await device.tracker.report({ ...reading(duringPause()), accuracy: 8 })
		expect(await positionsOf(asset.id)).toHaveLength(0)
		const [row] = await db.select().from(trackers).where(eq(trackers.id, trackerId))
		expect(row?.lastSeenAt).toBeNull()

		await journalPause(asset.id)
		await device.tracker.report({ ...reading(beforePause), accuracy: 8 })
		expect(await positionsOf(asset.id)).toHaveLength(1)
	})
})

describe('organizationTracker.bind checks', () => {
	it("answers NOT_FOUND for another Organization's device", async () => {
		const owner = await signUpAndAuthenticate()
		const ownerOrg = await createOrganizationAs(owner.ctx)
		const device = await createDevice(owner.ctx, ownerOrg.id)

		const other = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(other.ctx)
		const { operation, asset } = await openedOperationWithAssetAs(other.ctx, otherOrg.id)
		await expect(
			createCaller(other.ctx).organizationTracker.bind({
				organizationTrackerId: device.id,
				operationId: operation.id,
				assetId: asset.id,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('ends a binding left on a closed Operation and binds to the next one', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const closed = await openedOperationWithAssetAs(ctx, org.id)
		const next = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const device = await createDevice(ctx, org.id)
		const { trackerId: firstId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: closed.operation.id,
			assetId: closed.asset.id,
		})
		await caller.operation.update({ id: closed.operation.id, status: 'CLOSED' })

		const { trackerId: secondId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: next.operation.id,
			assetId: next.asset.id,
		})

		const history = await caller.organizationTracker.bindingHistory({
			organizationTrackerId: device.id,
		})
		expect(history.map((b) => [b.trackerId, b.endedAt === null])).toEqual([
			[secondId, true],
			[firstId, false],
		])
		await caller.tracker.reportByNode({ nodeId: device.nodeId, ...reading(new Date()) })
		expect(await positionsOf(next.asset.id)).toHaveLength(1)
	})

	it('still refuses a second binding while the first Operation is not closed', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const first = await openedOperationWithAssetAs(ctx, org.id)
		const second = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const device = await createDevice(ctx, org.id)
		await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: first.operation.id,
			assetId: first.asset.id,
		})
		await expect(
			caller.organizationTracker.bind({
				organizationTrackerId: device.id,
				operationId: second.operation.id,
				assetId: second.asset.id,
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
	})
})

async function seedFake(ctx: Context) {
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
	const secret = crypto.randomUUID()
	const trackerId = crypto.randomUUID()
	await db.insert(trackers).values({
		id: trackerId,
		operationId: operation.id,
		kind: 'fake',
		label: 'Faux moyen',
		secretHash: hashTrackerSecret(secret),
		assetId: asset.id,
	})
	const device = createCaller({
		session: null,
		headers: new Headers({ 'x-tracker-secret': secret }),
	})
	return { asset, trackerId, device }
}

describe('tracker reception by secret', () => {
	it('keeps moving a fake Moyen that is not in Pause', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const { asset, device } = await seedFake(ctx)
		await device.tracker.report({ ...reading(new Date()), accuracy: 8 })
		await device.tracker.report({ ...reading(new Date()), lat: 48.86, accuracy: 8 })
		expect(await positionsOf(asset.id)).toHaveLength(2)
	})

	it('refuses the secret of an ended binding', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const { asset, trackerId, device } = await seedFake(ctx)
		await db.update(trackers).set({ endedAt: new Date() }).where(eq(trackers.id, trackerId))
		await expect(
			device.tracker.report({ ...reading(new Date()), accuracy: 8 }),
		).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
		expect(await positionsOf(asset.id)).toHaveLength(0)
	})
})

describe('the same tracker reading sent twice', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	function publishesOf(calls: unknown[][], trackerId: string) {
		return calls.filter(([topic]) => String(topic).endsWith(`/tracker-${trackerId}`))
	}

	it('by secret, stores one row and broadcasts once', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const { asset, trackerId, device } = await seedFake(ctx)
		const sent = { ...reading(new Date()), accuracy: 8 }
		const publish = vi.spyOn(mqttClient, 'publishAsync')

		await device.tracker.report(sent)
		await device.tracker.report(sent)

		expect(await positionsOf(asset.id)).toHaveLength(1)
		expect(publishesOf(publish.mock.calls, trackerId)).toHaveLength(1)
	})

	it('by node id, keeps the first row even when the second has other coordinates', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const device = await createDevice(ctx, org.id)
		const { trackerId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: operation.id,
			assetId: asset.id,
		})
		const capturedAt = new Date()
		const publish = vi.spyOn(mqttClient, 'publishAsync')

		await caller.tracker.reportByNode({ nodeId: device.nodeId, ...reading(capturedAt) })
		await caller.tracker.reportByNode({ nodeId: device.nodeId, ...reading(capturedAt), lat: 48.9 })

		const rows = await positionsOf(asset.id)
		expect(rows.map((row) => row.lat)).toEqual([48.85])
		expect(publishesOf(publish.mock.calls, trackerId)).toHaveLength(1)
	})
})
