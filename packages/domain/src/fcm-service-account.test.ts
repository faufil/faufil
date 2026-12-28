import { describe, expect, it } from 'vitest'

import { serverConfig, validateServerConfig } from './server-config'

// The Firebase service-account key, parsed down to the three fields FCM signs with.
describe('FCM_SERVICE_ACCOUNT_JSON', () => {
	it('assembles FCM from the service-account JSON, and leaves it out when unset', () => {
		const json = JSON.stringify({
			type: 'service_account',
			project_id: 'faufil-test',
			client_email: 'push@faufil-test.iam.gserviceaccount.com',
			private_key: 'pem',
		})
		expect(serverConfig({ FCM_SERVICE_ACCOUNT_JSON: json }).fcm).toEqual({
			projectId: 'faufil-test',
			clientEmail: 'push@faufil-test.iam.gserviceaccount.com',
			privateKey: 'pem',
		})
		expect(serverConfig({}).fcm).toBeUndefined()
	})

	it('stops the server on a key that is not JSON or misses a field', () => {
		expect(() => validateServerConfig({ FCM_SERVICE_ACCOUNT_JSON: '{"project_id":"p"}' })).toThrow(
			/FCM_SERVICE_ACCOUNT_JSON/,
		)
		expect(() => validateServerConfig({ FCM_SERVICE_ACCOUNT_JSON: 'not json' })).toThrow(
			/FCM_SERVICE_ACCOUNT_JSON/,
		)
	})

	it('never echoes the key back in the error', () => {
		const secret = '{"private_key":"secret"}'
		expect(() => validateServerConfig({ FCM_SERVICE_ACCOUNT_JSON: secret })).toThrow(
			expect.objectContaining({ message: expect.not.stringContaining('secret') }),
		)
	})
})
