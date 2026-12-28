import { and, db, deviceRegistrations, eq, instanceAuditLog, pool } from '@faufil/db'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'
import { DEVICE_ADDRESS_REASSIGNED_AUDIT_ACTION } from './device-upsert'

afterAll(async () => {
	await pool.end()
})

function uniqueAddress(): string {
	return `https://ntfy.example.test/up/${crypto.randomUUID()}`
}

async function rowsForAddress(address: string) {
	return db.select().from(deviceRegistrations).where(eq(deviceRegistrations.address, address))
}

// A takeover stays possible (two shifts on one phone) but is never
// silent: it leaves a line in the instance audit log, without the address itself.
describe('device router, address taken over by another account', () => {
	async function reassignmentsBy(actorUserId: string) {
		return db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.actorUserId, actorUserId),
					eq(instanceAuditLog.action, DEVICE_ADDRESS_REASSIGNED_AUDIT_ACTION),
				),
			)
	}

	for (const procedure of ['register', 'refresh'] as const) {
		it(`${procedure} by another account logs previous owner, new owner and channel`, async () => {
			const alice = await signUpAndAuthenticate()
			const bob = await signUpAndAuthenticate()
			const address = uniqueAddress()
			await createCaller(alice.ctx).device.register({
				platform: 'android',
				channel: 'unifiedpush',
				address,
			})

			await createCaller(bob.ctx).device[procedure]({
				platform: 'android',
				channel: 'unifiedpush',
				address,
			})

			const rows = await reassignmentsBy(bob.userId)
			expect(rows).toHaveLength(1)
			expect(rows[0]?.targetId).toBe(alice.userId)
			expect(rows[0]?.metadata).toMatchObject({
				previousUserId: alice.userId,
				newUserId: bob.userId,
				channel: 'unifiedpush',
			})
			expect(JSON.stringify(rows[0])).not.toContain(address)
			expect((await rowsForAddress(address))[0]?.userId).toBe(bob.userId)
		})
	}

	it('a re-registration by the same account adds nothing', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const base = { platform: 'android', channel: 'unifiedpush', address: uniqueAddress() } as const
		await caller.device.register(base)
		await caller.device.register(base)
		await caller.device.refresh(base)
		expect(await reassignmentsBy(userId)).toHaveLength(0)
	})
})

// A UnifiedPush address pointing at the server or a private network is
// refused unless its host is listed in UNIFIEDPUSH_ALLOWED_HOSTS.
describe('device router, UnifiedPush address check', () => {
	it.each([
		'http://127.0.0.1:8083/up/x',
		'https://192.168.1.10/up/x',
		'https://localhost/up/x',
		'http://ntfy.example.test/up/x',
	])('refuses %s with PUSH_ADDRESS_REFUSED', async (address) => {
		const { ctx } = await signUpAndAuthenticate()
		const error = await createCaller(ctx)
			.device.register({ platform: 'android', channel: 'unifiedpush', address })
			.catch((e: unknown) => e)
		expect(error).toMatchObject({ code: 'BAD_REQUEST', cause: { code: 'PUSH_ADDRESS_REFUSED' } })
		expect(await rowsForAddress(address)).toHaveLength(0)
	})

	it('accepts a listed host over http', async () => {
		vi.stubEnv('UNIFIEDPUSH_ALLOWED_HOSTS', 'ntfy,192.168.1.10')
		try {
			const { ctx } = await signUpAndAuthenticate()
			const address = `http://192.168.1.10:8083/up/${crypto.randomUUID()}`
			const device = await createCaller(ctx).device.register({
				platform: 'android',
				channel: 'unifiedpush',
				address,
			})
			expect(device.address).toBe(address)
		} finally {
			vi.unstubAllEnvs()
		}
	})

	it('leaves apns addresses alone', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const address = `apns-token-${crypto.randomUUID()}`
		const device = await createCaller(ctx).device.register({
			platform: 'ios',
			channel: 'apns',
			address,
		})
		expect(device.address).toBe(address)
	})
})
