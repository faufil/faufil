import type { MqttClient } from 'mqtt'

// MQTT_URL carries the relay password (`mqtt://navis:<password>@mqtt:1883`):
// whatever is logged about the connection shows this form instead.
export function redactMqttUrl(url: string): string {
	try {
		new URL(url)
	} catch {
		return '[invalid MQTT_URL]'
	}
	return url.replace(/^([^:/]+:\/\/[^:/@]*:)[^@/]*@/, '$1***@')
}

function passwordOf(url: string): string {
	try {
		return decodeURIComponent(new URL(url).password)
	} catch {
		return ''
	}
}

// An `error` event nobody listens to throws and stops the process: the relay
// restarting, or a script importing @faufil/shared on a pod the relay refuses.
// The client keeps reconnecting on its own. The same error repeats on each attempt,
// so it is written once until the connection comes back.
export function logMqttErrors(client: MqttClient, url: string): void {
	const safeUrl = redactMqttUrl(url)
	const password = passwordOf(url)
	let lastMessage: string | undefined
	client.on('error', (error) => {
		let message = error.message.split(url).join(safeUrl)
		if (password !== '') message = message.split(password).join('***')
		if (message === lastMessage) return
		lastMessage = message
		console.error(`[mqtt] ${safeUrl}: ${message}`)
	})
	client.on('connect', () => {
		lastMessage = undefined
	})
}
