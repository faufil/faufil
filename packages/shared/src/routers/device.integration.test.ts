import { db, deviceRegistrations, eq, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'
import { pruneDeviceAddress } from './device'

afterAll(async () => {
	await pool.end()
})

// A globally-unique push address per call, so parallel tests never collide on the
// table's unique-on-address constraint.
function uniqueAddress(): string {
	return `https://ntfy.example.test/up/${crypto.randomUUID()}`
}

async function rowsForAddress(address: string) {
	return db.select().from(deviceRegistrations).where(eq(deviceRegistrations.address, address))
}

describe('device router — registry', () => {
	it('register creates a row owned by the caller, returning the device', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const address = uniqueAddress()

		const device = await createCaller(ctx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})

		expect(device.userId).toBe(userId)
		expect(device.platform).toBe('android')
		expect(device.channel).toBe('unifiedpush')
		expect(device.address).toBe(address)
		expect(await rowsForAddress(address)).toHaveLength(1)
	})

	it('a User may register any number of devices (N devices, one row each)', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const androidAddress = uniqueAddress()
		const iosAddress = `apns-token-${crypto.randomUUID()}`

		await caller.device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address: androidAddress,
		})
		await caller.device.register({ platform: 'ios', channel: 'apns', address: iosAddress })

		const mine = await db
			.select()
			.from(deviceRegistrations)
			.where(eq(deviceRegistrations.userId, userId))
		expect(mine).toHaveLength(2)
		expect(mine.map((r) => r.address).sort()).toEqual([androidAddress, iosAddress].sort())
	})

	it('re-registering the same address is idempotent — one row, createdAt preserved', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const address = uniqueAddress()

		const first = await caller.device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})
		const second = await caller.device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})

		expect(await rowsForAddress(address)).toHaveLength(1)
		expect(second.id).toBe(first.id)
		expect(second.createdAt.getTime()).toBe(first.createdAt.getTime())
	})

	it('refresh bumps lastSeenAt without duplicating the row', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const address = uniqueAddress()

		const registered = await caller.device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})
		// now() has second-ish resolution; wait so the bump is observable.
		await new Promise((r) => setTimeout(r, 1100))
		const refreshed = await caller.device.refresh({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})

		expect(refreshed.id).toBe(registered.id)
		expect(refreshed.lastSeenAt.getTime()).toBeGreaterThan(registered.lastSeenAt.getTime())
		expect(await rowsForAddress(address)).toHaveLength(1)
	})

	it('a channel that moves to another User migrates ownership, never fans out', async () => {
		const alice = await signUpAndAuthenticate()
		const bob = await signUpAndAuthenticate()
		const address = uniqueAddress()

		await createCaller(alice.ctx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})
		const migrated = await createCaller(bob.ctx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})

		const rows = await rowsForAddress(address)
		expect(rows).toHaveLength(1)
		expect(migrated.userId).toBe(bob.userId)
		expect(rows[0]?.userId).toBe(bob.userId)
	})

	it('deregister removes the caller device (logout)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const address = uniqueAddress()

		await caller.device.register({ platform: 'android', channel: 'unifiedpush', address })
		const result = await caller.device.deregister({ address })

		expect(result.removed).toBe(1)
		expect(await rowsForAddress(address)).toHaveLength(0)
	})

	it('deregister cannot remove another User device (scoped to the caller)', async () => {
		const alice = await signUpAndAuthenticate()
		const bob = await signUpAndAuthenticate()
		const address = uniqueAddress()

		await createCaller(alice.ctx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})
		// Bob tries to deregister Alice's address — no-op, her row survives.
		const result = await createCaller(bob.ctx).device.deregister({ address })

		expect(result.removed).toBe(0)
		expect(await rowsForAddress(address)).toHaveLength(1)
	})
})

describe('pruneDeviceAddress — lazy prune on dead address', () => {
	it('removes the row for a dead address regardless of owner, and reports the count', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const address = uniqueAddress()
		await createCaller(ctx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})

		const removed = await pruneDeviceAddress(address)
		expect(removed).toBe(1)
		expect(await rowsForAddress(address)).toHaveLength(0)
	})

	it('is idempotent — pruning an already-gone address removes nothing', async () => {
		const removed = await pruneDeviceAddress(uniqueAddress())
		expect(removed).toBe(0)
	})
})

// These three columns exist so Supervision terrain can answer "what is this
// person running?". They were already computed on the client and already sent to the
// server — but only on a feedback submission, which most testers never make, so nothing
// durable was ever recorded.
describe('device router — reported device info', () => {
	it('records os/app version and model on register', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const address = uniqueAddress()

		const device = await createCaller(ctx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
			osVersion: '14',
			appVersion: '1.4.0 (28)',
			deviceModel: 'Pixel 9a',
		})

		expect(device.osVersion).toBe('14')
		expect(device.appVersion).toBe('1.4.0 (28)')
		expect(device.deviceModel).toBe('Pixel 9a')
	})

	// An App Terrain older than this ticket sends no such keys at all. It must keep
	// registering for push exactly as before — the fields are simply unknown.
	it('accepts a registration that omits them entirely, leaving them null', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const address = uniqueAddress()

		const device = await createCaller(ctx).device.register({
			platform: 'ios',
			channel: 'apns',
			address,
		})

		expect(device.osVersion).toBeNull()
		expect(device.appVersion).toBeNull()
		expect(device.deviceModel).toBeNull()
	})

	// The reason the upsert coalesces instead of assigning `excluded` blindly: one launch
	// of an older build (or a device-info read that degraded to nulls — device-info.ts
	// never throws, it returns nulls) would otherwise wipe the page back to "inconnu".
	it('a later refresh that reports nothing does not erase what is already known', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const address = uniqueAddress()

		await caller.device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
			osVersion: '14',
			appVersion: '1.4.0 (28)',
			deviceModel: 'Pixel 9a',
		})
		const refreshed = await caller.device.refresh({
			platform: 'android',
			channel: 'unifiedpush',
			address,
		})

		expect(refreshed.osVersion).toBe('14')
		expect(refreshed.appVersion).toBe('1.4.0 (28)')
		expect(refreshed.deviceModel).toBe('Pixel 9a')
	})

	it('a refresh that does report them updates to the new values', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const address = uniqueAddress()

		await caller.device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address,
			osVersion: '14',
			appVersion: '1.4.0 (28)',
		})
		const refreshed = await caller.device.refresh({
			platform: 'android',
			channel: 'unifiedpush',
			address,
			osVersion: '15',
			appVersion: '1.5.0 (31)',
		})

		expect(refreshed.osVersion).toBe('15')
		expect(refreshed.appVersion).toBe('1.5.0 (31)')
	})
})

// The app declares whether urgent pushes can pierce on this device.
describe('device router — critical grant', () => {
	it('defaults to not granted, records a grant, and a refresh can revoke it', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const base = { platform: 'ios', channel: 'apns', address: uniqueAddress() } as const

		expect((await caller.device.register(base)).criticalGranted).toBe(false)
		const granted = await caller.device.refresh({ ...base, criticalGranted: true })
		expect(granted.criticalGranted).toBe(true)
		// An older build says nothing: the last declaration stands.
		expect((await caller.device.refresh(base)).criticalGranted).toBe(true)
		const revoked = await caller.device.refresh({ ...base, criticalGranted: false })
		expect(revoked.criticalGranted).toBe(false)
	})
})
