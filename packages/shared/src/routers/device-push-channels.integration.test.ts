import { generateKeyPairSync } from 'node:crypto'

import { pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { anonymousCtx, createCaller, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// `pushChannels` announces exactly the transports the
// production dispatcher would run with (`activePushChannels`), the env-gated set
// `pushTransportsFromEnv`/`transports.test.ts` already cover in isolation; this proves the
// procedure itself is wired to that same source, behind auth, for a real caller. Split out of
// device.integration.test.ts as its own file: a distinct procedure, not interleaved
// with the rest of the device registry's tests.
describe('device.pushChannels — announced channels', () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('announces only unifiedpush without an APNs config (self-hosted default)', async () => {
		vi.stubEnv('APNS_KEY_P8', '')
		vi.stubEnv('APNS_KEY_ID', '')
		vi.stubEnv('APNS_TEAM_ID', '')
		vi.stubEnv('APNS_BUNDLE_ID', '')
		const { ctx } = await signUpAndAuthenticate()

		const channels = await createCaller(ctx).device.pushChannels()

		expect(channels).toEqual(['unifiedpush'])
	})

	it('adds apns once the managed-tier config is present', async () => {
		const { privateKey } = generateKeyPairSync('ec', {
			namedCurve: 'P-256',
			privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
			publicKeyEncoding: { type: 'spki', format: 'pem' },
		})
		vi.stubEnv('APNS_KEY_P8', privateKey)
		vi.stubEnv('APNS_KEY_ID', 'KEY123')
		vi.stubEnv('APNS_TEAM_ID', 'TEAM123')
		vi.stubEnv('APNS_BUNDLE_ID', 'com.navisfield')
		const { ctx } = await signUpAndAuthenticate()

		const channels = await createCaller(ctx).device.pushChannels()

		expect(channels.sort()).toEqual(['apns', 'unifiedpush'])
	})

	it('rejects an unauthenticated caller', async () => {
		await expect(createCaller(anonymousCtx).device.pushChannels()).rejects.toThrow()
	})
})
