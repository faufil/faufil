import { pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// `fcm` is announced on the managed tier only, where the service-account key is set.
// Without it the app never asks Google for a token (fcm.ts starts only for an announced channel).
describe('device.pushChannels, FCM', () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('announces fcm once the service-account key is present', async () => {
		vi.stubEnv(
			'FCM_SERVICE_ACCOUNT_JSON',
			JSON.stringify({
				project_id: 'faufil-test',
				client_email: 'push@faufil-test.iam.gserviceaccount.com',
				private_key: 'pem',
			}),
		)
		const { ctx } = await signUpAndAuthenticate()

		expect(await createCaller(ctx).device.pushChannels()).toContain('fcm')
	})

	it('does not announce fcm without it (self-hosted)', async () => {
		vi.stubEnv('FCM_SERVICE_ACCOUNT_JSON', '')
		const { ctx } = await signUpAndAuthenticate()

		expect(await createCaller(ctx).device.pushChannels()).not.toContain('fcm')
	})
})
