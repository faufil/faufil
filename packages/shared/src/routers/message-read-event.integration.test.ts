import { pool } from '@faufil/db'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type RealtimeEvent, emitTourChanged, realtimeEventBus } from '../realtime-events'
import { setUpMessagingFixture } from '../testing/messaging-fixture'
import { addOutsider } from '../testing/messaging-outsider'
import { createCaller } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// A recorded read emits `message.read`, so App PC refreshes « Pas encore lu ».
describe('message.read event', () => {
	let reads: Array<Extract<RealtimeEvent, { type: 'message.read' }>> = []
	const listener = (event: RealtimeEvent) => {
		if (event.type === 'message.read') reads.push(event)
	}
	beforeEach(() => {
		reads = []
		realtimeEventBus.emitter.on('event', listener)
	})
	afterEach(() => {
		realtimeEventBus.emitter.off('event', listener)
	})
	const readsOf = (operationId: string) => reads.filter((e) => e.operationId === operationId)

	it('markRead emits once with the fil, and a second read of the same message emits nothing', async () => {
		const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
		const sent = await createCaller(adminCtx).message.send({
			operationId: operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			text: 'Direction nord',
		})

		await createCaller(memberCtx).message.markRead({ messageId: sent.id })
		await createCaller(memberCtx).message.markRead({ messageId: sent.id })

		expect(readsOf(operation.id)).toEqual([
			{
				type: 'message.read',
				operationId: operation.id,
				targetType: 'asset',
				targetOrganizationId: null,
				targetTeamId: null,
				targetAssetId: asset.id,
			},
		])
	})

	it('markThreadRead emits one event for the whole fil, nothing when nothing was unread', async () => {
		const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
		const assetFil = { operationId: operation.id, targetType: 'asset' as const }
		await createCaller(memberCtx).message.send({ ...assetFil, targetAssetId: asset.id, text: 'A' })
		await createCaller(memberCtx).message.send({ ...assetFil, targetAssetId: asset.id, text: 'B' })

		await createCaller(adminCtx).message.markThreadRead({ ...assetFil, targetAssetId: asset.id })
		await createCaller(adminCtx).message.markThreadRead({ ...assetFil, targetAssetId: asset.id })

		expect(readsOf(operation.id)).toHaveLength(1)
		expect(readsOf(operation.id)[0]).toMatchObject({ targetType: 'asset', targetAssetId: asset.id })
	})

	it('is only told to those who may read the fil, and never on the field channel', async () => {
		const fixture = await setUpMessagingFixture()
		const { adminCtx, memberCtx, operation, asset } = fixture
		const outsiderCtx = await addOutsider(fixture)
		const sent = await createCaller(adminCtx).message.send({
			operationId: operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			text: 'Direction nord',
		})

		const open = async (subscription: AsyncIterable<RealtimeEvent>) =>
			subscription[Symbol.asyncIterator]()
		const input = { operationId: operation.id }
		const admin = await open(await createCaller(adminCtx).realtime.subscribe(input))
		const outsider = await open(await createCaller(outsiderCtx).realtime.subscribe(input))
		const field = await open(await createCaller(memberCtx).realtime.subscribeField(input))
		// The send's Journal entry may still be on its way: look only at the two types compared.
		const readOrMarker = async (iterator: AsyncIterator<RealtimeEvent>) => {
			while (true) {
				const { value } = await iterator.next()
				if (value?.type === 'message.read' || value?.type === 'tour.changed') return value.type
			}
		}
		const adminNext = readOrMarker(admin)
		const outsiderNext = readOrMarker(outsider)
		const fieldNext = readOrMarker(field)

		await createCaller(memberCtx).message.markRead({ messageId: sent.id })
		// A marker after the read: whoever skipped the read gets the marker first.
		emitTourChanged(operation.id)

		expect(await adminNext).toBe('message.read')
		expect(await outsiderNext).toBe('tour.changed')
		expect(await fieldNext).toBe('tour.changed')
		await Promise.all([admin.return?.(), outsider.return?.(), field.return?.()])
	})
})
