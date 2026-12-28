import { pool } from '@faufil/db'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type RealtimeEvent, realtimeEventBus } from '../realtime-events'
import { setUpMessagingFixture } from '../testing/messaging-fixture'
import { addOutsider } from '../testing/messaging-outsider'
import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Same read rights as `markThreadRead`: knowing a message's id is not enough.
describe('message.markRead access', () => {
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

	it('refuses a caller who may not read the fil, and records nothing', async () => {
		const fixture = await setUpMessagingFixture()
		const { adminCtx, operation, asset } = fixture
		const outsiderCtx = await addOutsider(fixture)
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const sent = await createCaller(adminCtx).message.send({
			operationId: operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			text: 'Direction nord',
		})

		for (const ctx of [outsiderCtx, strangerCtx]) {
			await expect(
				createCaller(ctx).message.markRead({ messageId: sent.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}

		expect(reads.filter((e) => e.operationId === operation.id)).toEqual([])
		const recipients = await createCaller(adminCtx).message.recipients({ messageId: sent.id })
		expect(recipients.flatMap((row) => row.readers)).toEqual([])
	})
})
