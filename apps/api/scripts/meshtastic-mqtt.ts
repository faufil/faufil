// The public-reception daemon (tracer-bullet). A standalone Node process,
// sibling of fake-positions.ts: it authenticates as an Instance Manager, periodically
// discovers the registered+bound public Meshtastic nodes across the whole instance, subscribes
// to a public MQTT broker (mqtt.meshtastic.org by default), decodes the cleartext Position
// frames of `mode='public'` nodes, and injects them via `tracker.reportByNode` (T2) — which
// resolves nodeId → binding server-side and rejects an unregistered one. Speaks ONLY the public
// API (the `AppRouter` type + pure driver helpers), never server code.
//
//   meshtastic:mqtt -- [--brokerUrl=mqtt://mqtt.meshtastic.org] [--rediscoverMs=60000]
//   Credentials come from MESHTASTIC_MQTT_IM_EMAIL / MESHTASTIC_MQTT_IM_PASSWORD (or
//   --email/--password). See infra/k8s/meshtastic-mqtt.yaml.
//
// NOTE (device-QA): the MQTT connection + the Meshtastic ServiceEnvelope → Position protobuf
// decode (`@meshtastic/js`) can only be exercised against the real public broker with real
// hardware on the mesh, so the concrete source isn't wired here — `openMeshtasticMqttSource`
// returns an unavailable stub, and the daemon runs as a clean no-op until it's wired. The
// decode/filter/map core it feeds (`meshtastic-mqtt-driver.ts`) is fully unit-tested, and the
// discovery query (`tracker.listPublicMeshtasticNodes`) is integration-tested.
import type { AppRouter } from '@faufil/shared'
import { type TRPCClient, createTRPCClient, httpBatchLink } from '@trpc/client'

import {
	type PublicMeshtasticFrame,
	isKnownPublicNode,
	publicFrameToReport,
	toKnownNodeSet,
} from './meshtastic-mqtt-driver'

const API_URL = process.env.VITE_API_URL ?? 'http://localhost:3002'
const WEB_ORIGIN = process.env.FAUFIL_WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173'
const DEFAULT_BROKER_URL = 'mqtt://mqtt.meshtastic.org'
const DEFAULT_REDISCOVER_MS = 60_000

function parseArgs(): Map<string, string> {
	const args = new Map<string, string>()
	for (const arg of process.argv.slice(2)) {
		const [key, value] = arg.replace(/^--/, '').split('=')
		if (key && value !== undefined) args.set(key, value)
	}
	return args
}

// Same REST sign-in as fake-positions.ts — the Origin header satisfies Better Auth's
// trustedOrigins for a non-browser request; the daemon reuses the returned session cookie.
async function signIn(email: string, password: string): Promise<string> {
	const response = await fetch(`${API_URL}/api/auth/sign-in/email`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: WEB_ORIGIN },
		body: JSON.stringify({ email, password }),
	})
	if (!response.ok) throw new Error(`sign-in failed: ${response.status} ${await response.text()}`)
	const cookies = response.headers.getSetCookie()
	if (cookies.length === 0) throw new Error('sign-in succeeded but no session cookie returned')
	return cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}

function createOperatorClient(cookie: string): TRPCClient<AppRouter> {
	return createTRPCClient<AppRouter>({
		links: [httpBatchLink({ url: `${API_URL}/trpc`, headers: () => ({ Cookie: cookie }) })],
	})
}

// The device-QA seam over the public MQTT broker + protobuf decode. The concrete source
// connects via MQTT, subscribes to the Position topics, decodes each ServiceEnvelope with
// `@meshtastic/js`, and calls `onFrame` with a normalized `PublicMeshtasticFrame`.
export interface MeshtasticMqttSource {
	onFrame(handler: (frame: PublicMeshtasticFrame) => void): void
	close(): Promise<void>
}

function createUnavailableMqttSource(brokerUrl: string): MeshtasticMqttSource {
	console.warn(
		`[meshtastic-mqtt] MQTT source not wired (broker ${brokerUrl}) — running as a no-op until @meshtastic/js + broker connection land (pending device QA).`,
	)
	return {
		onFrame() {},
		async close() {},
	}
}

// device-QA: replace with the real MQTT + `@meshtastic/js` ServiceEnvelope decode.
export function openMeshtasticMqttSource(brokerUrl: string): MeshtasticMqttSource {
	return createUnavailableMqttSource(brokerUrl)
}

async function main(): Promise<void> {
	const args = parseArgs()
	const email = args.get('email') ?? process.env.MESHTASTIC_MQTT_IM_EMAIL
	const password = args.get('password') ?? process.env.MESHTASTIC_MQTT_IM_PASSWORD
	if (!email || !password) {
		throw new Error(
			'Missing IM credentials: set MESHTASTIC_MQTT_IM_EMAIL / MESHTASTIC_MQTT_IM_PASSWORD or pass --email/--password.',
		)
	}
	const brokerUrl = args.get('brokerUrl') ?? DEFAULT_BROKER_URL
	const rediscoverMs = Number(args.get('rediscoverMs') ?? DEFAULT_REDISCOVER_MS)

	const client = createOperatorClient(await signIn(email, password))

	// Discovery: the set of node ids we forward, refreshed periodically (cross-op).
	let knownNodes = toKnownNodeSet(await client.tracker.listPublicMeshtasticNodes.query())
	console.log(`[meshtastic-mqtt] discovered ${knownNodes.size} public node(s)`)
	const rediscover = setInterval(async () => {
		try {
			knownNodes = toKnownNodeSet(await client.tracker.listPublicMeshtasticNodes.query())
		} catch (error) {
			console.error('[meshtastic-mqtt] rediscovery failed', error)
		}
	}, rediscoverMs)

	const source = openMeshtasticMqttSource(brokerUrl)
	source.onFrame((frame) => {
		const report = publicFrameToReport(frame, new Date())
		// Filter to discovered nodes before the API call; the server also rejects an
		// unregistered nodeId (NOT_FOUND), which we swallow so a stray frame is a clean drop.
		if (!report || !isKnownPublicNode(report.nodeId, knownNodes)) return
		client.tracker.reportByNode.mutate(report).catch(() => {
			// Unregistered / no active binding — ignore cleanly (AC).
		})
	})

	const shutdown = async () => {
		clearInterval(rediscover)
		await source.close()
		process.exit(0)
	}
	process.on('SIGINT', shutdown)
	process.on('SIGTERM', shutdown)
}

main().catch((error) => {
	console.error('[meshtastic-mqtt] fatal', error)
	process.exit(1)
})
