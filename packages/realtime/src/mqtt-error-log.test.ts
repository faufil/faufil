import mqtt from 'mqtt'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { logMqttErrors, redactMqttUrl } from './mqtt-error-log'

const PASSWORD = '0123456789abcdef0123456789abcdef'

function clientFor(url: string) {
	const client = mqtt.connect(url, { manualConnect: true })
	logMqttErrors(client, url)
	return client
}

describe('redactMqttUrl', () => {
	it('hides the password and keeps the user, host and port', () => {
		expect(redactMqttUrl(`mqtt://navis:${PASSWORD}@mqtt:1883`)).toBe('mqtt://navis:***@mqtt:1883')
	})

	it('leaves an address without a password unchanged', () => {
		expect(redactMqttUrl('mqtt://localhost:1883')).toBe('mqtt://localhost:1883')
	})

	it('never returns an address it cannot parse', () => {
		expect(redactMqttUrl(`not a url ${PASSWORD}`)).toBe('[invalid MQTT_URL]')
	})
})

describe('logMqttErrors', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('removes the password from an error message that repeats the address', () => {
		const logged: string[] = []
		vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
			logged.push(args.map(String).join(' '))
		})

		const client = clientFor(`mqtt://navis:${PASSWORD}@127.0.0.1:1`)
		client.emit('error', new Error(`cannot reach mqtt://navis:${PASSWORD}@127.0.0.1:1`))
		client.emit('error', new Error(`bad password ${PASSWORD}`))

		expect(logged).toHaveLength(2)
		expect(logged.join('\n')).not.toContain(PASSWORD)
	})

	it('writes a repeated error once, and again after the connection came back', () => {
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

		const client = clientFor('mqtt://127.0.0.1:1')
		client.emit('error', new Error('connect ECONNREFUSED 127.0.0.1:1'))
		client.emit('error', new Error('connect ECONNREFUSED 127.0.0.1:1'))
		expect(spy).toHaveBeenCalledTimes(1)

		client.emit('connect', { cmd: 'connack', returnCode: 0, sessionPresent: false })
		client.emit('error', new Error('connect ECONNREFUSED 127.0.0.1:1'))
		expect(spy).toHaveBeenCalledTimes(2)
	})
})
