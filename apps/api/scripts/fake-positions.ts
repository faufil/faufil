// The decoupled `fake-positions` driver. A standalone Node process
// that animates the fake Trackers of TRAINING Operations: each fake Moyen either
// follows its assigned POI route (and stops at the destination) or wanders within a
// bound around its spawn. It speaks ONLY the public API — the `AppRouter` type from
// @faufil/shared and pure helpers from @faufil/domain, never server code — so it stays a
// separate process with no coupling.
//
// Two modes coexist:
//
//   • CLI single-op (dev/QA, unchanged) — pass `--operationId` and an operator's
//     credentials; drives just that Operation's fakes:
//       pnpm --filter @faufil/api fake:positions -- \
//         --email=operator@example.test --password=... --operationId=... \
//         [--intervalMs=3000] [--speedKmh=12] [--wanderRadiusMeters=2000]
//
//   • Daemon (deployed on the cluster) — omit `--operationId`; authenticates as
//     an Instance Manager service account and periodically re-discovers, then covers the
//     fakes of EVERY TRAINING Operation of the instance, animating only the ACTIVE ones:
//       fake:positions -- [--intervalMs=3000] [--speedKmh=12] [--wanderRadiusMeters=2000]
//                         [--rediscoverMs=45000]
//     Credentials come from FAKE_POSITIONS_IM_EMAIL / FAKE_POSITIONS_IM_PASSWORD (or the
//     same --email/--password flags). See infra/k8s/fake-positions.yaml.
//
// Set up an exercise first via App PC (or `tracker.spawnFakes`): the Operation must
// be `TRAINING`; the daemon's service account must be an Instance Manager.

import type { RouteGeometry } from '@faufil/domain'
import type { AppRouter } from '@faufil/shared'
import { type TRPCClient, createTRPCClient, httpBatchLink } from '@trpc/client'

import {
	type DiscoveredFake,
	type FakeState,
	type ManualPlacement,
	type StepParams,
	applyManualOverride,
	reconcileTrackerStates,
	seedState,
	stepState,
} from './fake-positions-driver'

const API_URL = process.env.VITE_API_URL ?? 'http://localhost:3002'

// The sign-in Origin header must be one the server trusts — Better Auth's
// `trustedOrigins` is `FAUFIL_WEB_ORIGIN` split on ',' (packages/db/src/auth.ts).
// Deployed, this daemon's pod inherits `FAUFIL_WEB_ORIGIN` from navis-config, so this
// resolves to the App PC origin (e.g. https://faufil.app) and sign-in is accepted;
// locally it falls back to the dev origin. Same first-entry rule as @faufil/shared's
// getWebOrigin, inlined rather than imported to keep this script decoupled from server
// code (@faufil/shared is type-only here).
const WEB_ORIGIN = process.env.FAUFIL_WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173'

function parseArgs(): Map<string, string> {
	const args = new Map<string, string>()
	for (const arg of process.argv.slice(2)) {
		const [key, value] = arg.replace(/^--/, '').split('=')
		if (key && value !== undefined) args.set(key, value)
	}
	return args
}

// Same REST sign-in as simulate-position.ts / e2e's test-helpers — the Origin header
// satisfies Better Auth's trustedOrigins check for a non-browser request.
async function signIn(email: string, password: string): Promise<string> {
	const response = await fetch(`${API_URL}/api/auth/sign-in/email`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: WEB_ORIGIN },
		body: JSON.stringify({ email, password }),
	})
	if (!response.ok) {
		throw new Error(`sign-in failed: ${response.status} ${await response.text()}`)
	}
	const cookies = response.headers.getSetCookie()
	if (cookies.length === 0) throw new Error('sign-in succeeded but no session cookie was returned')
	return cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}

// One report client per Tracker, each carrying that Tracker's own secret — a device
// authenticates as itself on `tracker.report`, not via the operator session.
function createReportClientPool() {
	const reportClients = new Map<string, TRPCClient<AppRouter>>()
	return function reportClient(secret: string): TRPCClient<AppRouter> {
		let client = reportClients.get(secret)
		if (!client) {
			client = createTRPCClient<AppRouter>({
				links: [
					httpBatchLink({
						url: `${API_URL}/trpc`,
						headers: () => ({ 'x-tracker-secret': secret }),
					}),
				],
			})
			reportClients.set(secret, client)
		}
		return client
	}
}

// Map each dispatched Asset of one Operation to its current 'ok' route geometry (if any),
// by joining that Operation's active assignments to their latest route.
async function geometryByAssetForOperation(
	operatorClient: TRPCClient<AppRouter>,
	operationId: string,
): Promise<Map<string, RouteGeometry>> {
	const [active, routes] = await Promise.all([
		operatorClient.poiAssignment.listActive.query({ operationId }),
		operatorClient.poiAssignment.listRoutes.query({ operationId }),
	])
	const routeByAssignment = new Map(routes.map((route) => [route.poiAssignmentId, route]))
	const geometryByAsset = new Map<string, RouteGeometry>()
	for (const assignment of active) {
		const route = routeByAssignment.get(assignment.id)
		if (route?.status === 'ok' && route.geometry) {
			geometryByAsset.set(assignment.assetId, route.geometry)
		}
	}
	return geometryByAsset
}

// Advance every fake of one Operation by a tick and report each new position. Shared by
// both modes — the per-state movement lives in stepState (fake-positions-driver.ts).
async function driveOperation(
	operatorClient: TRPCClient<AppRouter>,
	reportClient: (secret: string) => TRPCClient<AppRouter>,
	operationId: string,
	states: FakeState[],
	params: StepParams,
) {
	// One extra per-Operation query (not per-tracker, User Story 8): the Assets'
	// current positions, so a fresh operator drag of a fake Moyen (`setManualPosition`,
	// `accuracy: null`) is picked up and its state realigned before the next step, rather
	// than the driver overwriting it. Reuses the existing public endpoint — no new channel.
	// A failure degrades to "no override this tick", never a crash.
	const [geometryByAsset, placementByAsset] = await Promise.all([
		geometryByAssetForOperation(operatorClient, operationId),
		currentPlacementByAsset(operatorClient, operationId),
	])
	await Promise.all(
		states.map(async (state) => {
			applyManualOverride(state, placementByAsset.get(state.assetId))
			const speed = stepState(state, geometryByAsset.get(state.assetId), params)
			try {
				await reportClient(state.secret).tracker.report.mutate({
					lat: state.lat,
					lon: state.lon,
					accuracy: 5 + Math.random() * 10,
					heading: state.heading,
					speed,
					batteryLevel: Math.round(state.battery),
					capturedAt: new Date(),
				})
				// Stamp only on success — this is the "own last report" the manual-override
				// check compares a later drag against.
				state.lastReportedAt = Date.now()
			} catch (error) {
				console.error(`report failed for ${state.trackerId}`, error)
			}
		}),
	)
}

// The Assets' current positions for one Operation, projected to the manual-override
// shape (`accuracy` marker + `updatedAt` as epoch ms). A missing row for an Asset simply
// means "no override candidate" for its fake.
async function currentPlacementByAsset(
	operatorClient: TRPCClient<AppRouter>,
	operationId: string,
): Promise<Map<string, ManualPlacement>> {
	const current = await operatorClient.position.listCurrent.query({ operationId })
	return new Map(
		current.map((row) => [
			row.assetId,
			{
				lat: row.lat,
				lon: row.lon,
				accuracy: row.accuracy,
				updatedAtMs: new Date(row.updatedAt).getTime(),
			},
		]),
	)
}

function stepParams(args: Map<string, string>): StepParams & { intervalMs: number } {
	const intervalMs = Number(args.get('intervalMs') ?? 3000)
	const speedKmh = Number(args.get('speedKmh') ?? 12)
	const wanderRadiusMeters = Number(args.get('wanderRadiusMeters') ?? 2000)
	return {
		intervalMs,
		// Distance covered per tick at the configured speed.
		stepMeters: (speedKmh * 1000 * intervalMs) / 3_600_000,
		speedMs: (speedKmh * 1000) / 3600,
		wanderRadiusMeters,
	}
}

// CLI single-op mode (unchanged behaviour): discover the fakes of one Operation once, then
// drive that Operation on a fixed interval.
async function runCli(args: Map<string, string>, email: string, password: string, opId: string) {
	const params = stepParams(args)
	const cookie = await signIn(email, password)
	const operatorClient = createTRPCClient<AppRouter>({
		links: [httpBatchLink({ url: `${API_URL}/trpc`, headers: () => ({ cookie }) })],
	})
	const reportClient = createReportClientPool()

	const fakes = await operatorClient.tracker.list.query({ operationId: opId })
	if (fakes.length === 0) {
		console.error(
			'No fake trackers on this operation. Provision some first (tracker.spawnFakes / App PC UI).',
		)
		process.exit(1)
	}

	const states: FakeState[] = fakes.map((fake) =>
		seedState({
			trackerId: fake.id,
			operationId: opId,
			assetId: fake.assetId,
			secret: fake.secret,
			spawnLat: fake.spawnLat,
			spawnLon: fake.spawnLon,
		}),
	)
	console.log(
		`Driving ${states.length} fake tracker(s) on operation ${opId} every ${params.intervalMs}ms.`,
	)

	let ticking = false
	async function tick() {
		if (ticking) return // never overlap ticks if the API is slow
		ticking = true
		try {
			await driveOperation(operatorClient, reportClient, opId, states, params)
		} catch (error) {
			console.error('tick failed', error)
		} finally {
			ticking = false
		}
	}
	setInterval(tick, params.intervalMs)
	void tick()
}

// Daemon mode: authenticate as an Instance Manager service account, periodically
// re-discover the fakes of EVERY TRAINING Operation, and animate only the ACTIVE ones.
// Position state is keyed by trackerId and preserved across re-discoveries; a new exercise
// is picked up and a deleted tracker / closed Operation dropped without a restart. Idle
// (no queries, no writes) whenever no ACTIVE Operation has a fake.
async function runDaemon(args: Map<string, string>, email: string, password: string) {
	const params = stepParams(args)
	const rediscoverMs = Number(args.get('rediscoverMs') ?? 45_000)
	const cookie = await signIn(email, password)
	const operatorClient = createTRPCClient<AppRouter>({
		links: [httpBatchLink({ url: `${API_URL}/trpc`, headers: () => ({ cookie }) })],
	})
	const reportClient = createReportClientPool()

	// The two live views, refreshed by re-discovery: the position state per tracker, and
	// which Operations are ACTIVE (the only ones we animate).
	let states = new Map<string, FakeState>()
	let activeOperationIds = new Set<string>()

	async function rediscover() {
		try {
			const rows = await operatorClient.tracker.listAllTrainingFakes.query()
			const discovered: DiscoveredFake[] = rows.map((row) => ({
				trackerId: row.trackerId,
				operationId: row.operationId,
				assetId: row.assetId,
				secret: row.secret,
				spawnLat: row.spawnLat,
				spawnLon: row.spawnLon,
			}))
			states = reconcileTrackerStates(states, discovered)
			activeOperationIds = new Set(
				rows.filter((row) => row.operationStatus === 'ACTIVE').map((row) => row.operationId),
			)
			const activeFakes = [...states.values()].filter((s) =>
				activeOperationIds.has(s.operationId),
			).length
			console.log(
				`Discovered ${states.size} fake tracker(s) across TRAINING ops; ${activeFakes} on ${activeOperationIds.size} ACTIVE op(s).`,
			)
		} catch (error) {
			// Keep the last known state on a transient discovery failure rather than
			// blanking everything — the next re-discovery reconciles again.
			console.error('rediscovery failed', error)
		}
	}

	let ticking = false
	async function tick() {
		if (ticking) return
		ticking = true
		try {
			// Group the animatable states by their ACTIVE Operation. Nothing to do (no
			// query, no write) when no ACTIVE op has a fake — a 24/7 process stays idle.
			const byOperation = new Map<string, FakeState[]>()
			for (const state of states.values()) {
				if (!activeOperationIds.has(state.operationId)) continue
				const list = byOperation.get(state.operationId)
				if (list) list.push(state)
				else byOperation.set(state.operationId, [state])
			}
			await Promise.all(
				[...byOperation.entries()].map(([operationId, opStates]) =>
					driveOperation(operatorClient, reportClient, operationId, opStates, params).catch(
						(error) => console.error(`tick failed for operation ${operationId}`, error),
					),
				),
			)
		} finally {
			ticking = false
		}
	}

	await rediscover()
	setInterval(() => void rediscover(), rediscoverMs)
	setInterval(tick, params.intervalMs)
	void tick()
}

async function main() {
	const args = parseArgs()
	const email = args.get('email') ?? process.env.FAKE_POSITIONS_IM_EMAIL
	const password = args.get('password') ?? process.env.FAKE_POSITIONS_IM_PASSWORD
	const operationId = args.get('operationId')

	if (!email || !password) {
		console.error(
			'Missing credentials: pass --email/--password (or set FAKE_POSITIONS_IM_EMAIL / FAKE_POSITIONS_IM_PASSWORD for daemon mode).',
		)
		process.exit(1)
	}

	if (operationId) {
		// CLI single-op mode — an operator (Admin/Éditeur) driving one exercise locally.
		await runCli(args, email, password, operationId)
	} else {
		// Daemon mode — an Instance Manager service account covering every TRAINING op.
		await runDaemon(args, email, password)
	}
}

main()
