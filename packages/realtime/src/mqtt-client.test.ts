import { afterEach, describe, expect, it, vi } from 'vitest'

import { connectMqtt } from './mqtt-client'

const PASSWORD = '0123456789abcdef0123456789abcdef'

describe('connectMqtt connection errors', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('logs a refused connection without the password, and does not throw', async () => {
		const logged: string[] = []
		vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
			logged.push(args.map(String).join(' '))
		})

		// Port 1 refuses at once: the client emits `error`, which crashes the process
		// when nobody listens to it.
		const client = connectMqtt({ url: `mqtt://navis:${PASSWORD}@127.0.0.1:1` })
		await vi.waitFor(() => expect(logged.length).toBeGreaterThan(0), { timeout: 5000 })
		await client.endAsync(true)

		expect(logged.join('\n')).toContain('mqtt://navis:***@127.0.0.1:1')
		expect(logged.join('\n')).not.toContain(PASSWORD)
	})
})
