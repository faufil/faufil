import { describe, expect, it } from 'vitest'

import { instanceConfig } from './instance-config'

describe('GET /instance-config', () => {
	it('is served publicly for the Field app', async () => {
		const res = await instanceConfig.request('/')

		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({
			service: 'faufil',
			webOrigin: expect.any(String),
			mapStyleUrl: null,
		})
	})
})
