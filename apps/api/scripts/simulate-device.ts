// Manual QA tool: moves a device through `POST /v1/readings`, the way a Traccar server or
// any third-party program would. Needs a Connector key (shown once when the Connector is
// created or its key replaced) and a device identifier. Enroll the device in that
// Connector and link it to a Moyen to see the Moyen move; an unknown identifier shows up
// among the detected devices instead.
//
// Usage:
//   pnpm --filter @faufil/api simulate:device -- --key=fck_... --device=860000000000001 \
//     [--lat=44.75] [--lon=5.37] [--intervalMs=5000] [--battery=90] [--name=Boîtier]

const API_URL = process.env.VITE_API_URL ?? 'http://localhost:3002'

function parseArgs(): Map<string, string> {
	const args = new Map<string, string>()
	for (const arg of process.argv.slice(2)) {
		const [key, ...rest] = arg.replace(/^--/, '').split('=')
		if (key && rest.length > 0) args.set(key, rest.join('='))
	}
	return args
}

// A slow walk with a little noise: about 1 m/s, heading turning slowly.
function step(state: { lat: number; lon: number; heading: number }, seconds: number) {
	const heading = (state.heading + (Math.random() - 0.5) * 30 + 360) % 360
	const metres = seconds * (0.8 + Math.random() * 0.4)
	const radians = (heading * Math.PI) / 180
	const lat = state.lat + (metres * Math.cos(radians)) / 111_320
	const lon = state.lon + (metres * Math.sin(radians)) / (111_320 * Math.cos((lat * Math.PI) / 180))
	return { lat, lon, heading, speed: metres / seconds }
}

async function main() {
	const args = parseArgs()
	const key = args.get('key')
	const deviceId = args.get('device')
	if (!key || !deviceId) {
		console.error(
			'Usage: --key=fck_... --device=<id> [--lat=] [--lon=] [--intervalMs=] [--battery=] [--name=]',
		)
		process.exit(1)
	}
	const intervalMs = Number(args.get('intervalMs') ?? 5000)
	let battery = Number(args.get('battery') ?? 90)
	const deviceName = args.get('name')
	let state = {
		lat: Number(args.get('lat') ?? 44.75),
		lon: Number(args.get('lon') ?? 5.37),
		heading: Math.random() * 360,
	}

	console.log(`[simulate-device] ${deviceId} → ${API_URL}/v1/readings every ${intervalMs}ms`)
	for (;;) {
		const next = step(state, intervalMs / 1000)
		state = { lat: next.lat, lon: next.lon, heading: next.heading }
		battery = Math.max(0, battery - 0.01)
		const response = await fetch(`${API_URL}/v1/readings`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
			body: JSON.stringify({
				readings: [
					{
						deviceId,
						...(deviceName ? { deviceName } : {}),
						lat: next.lat,
						lon: next.lon,
						heading: Math.round(next.heading),
						speed: Number(next.speed.toFixed(2)),
						accuracy: 8,
						batteryLevel: Math.round(battery),
						capturedAt: new Date().toISOString(),
					},
				],
			}),
		})
		const body = await response.text()
		console.log(`[simulate-device] ${response.status} ${body}`)
		if (response.status === 401 || response.status === 403) process.exit(1)
		await new Promise((resolve) => setTimeout(resolve, intervalMs))
	}
}

main().catch((error: unknown) => {
	console.error('[simulate-device]', error)
	process.exit(1)
})
