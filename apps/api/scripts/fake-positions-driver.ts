// The movement/discovery core of the `fake-positions` driver, extracted from the
// script's I/O so it can be unit-tested without a network or a database. The script
// (fake-positions.ts) wires these pure helpers to the tRPC client (discovery + report);
// everything here is deterministic given its inputs (the only non-determinism is the
// jitter the domain walk itself owns).

import { type RouteGeometry, advanceAlongRoute, boundedRandomWalk } from '@faufil/domain'

// A fake Tracker as discovered from the API — `tracker.list` (single-op CLI mode) and
// `tracker.listAllTrainingFakes` (daemon mode) both project into this shape.
export interface DiscoveredFake {
	trackerId: string
	operationId: string
	assetId: string
	secret: string
	spawnLat: number | null
	spawnLon: number | null
}

// In-memory position state for one fake Tracker, keyed by `trackerId`. Seeded from the
// provisioned spawn point on first appearance and never re-read from `asset_positions`
// (the driver stays fully decoupled).
export interface FakeState {
	trackerId: string
	operationId: string
	assetId: string
	secret: string
	lat: number
	lon: number
	heading: number
	spawn: { lat: number; lon: number }
	battery: number
	// Epoch ms of this state's own last successful report, stamped by the
	// script after each `tracker.report`. `applyManualOverride` compares a manual
	// placement's `updatedAt` against it to tell a fresh operator drag apart from the
	// driver's own just-written position. 0 until the first report.
	lastReportedAt: number
}

// The Asset's current position as `position.listCurrent` already returns it,
// narrowed to what the manual-override check needs. `accuracy === null` is the marker
// `setManualPosition` writes for a manual map drag (every driver report carries a
// non-null accuracy), so it's what tells an operator placement apart from a driver one.
export interface ManualPlacement {
	lat: number
	lon: number
	accuracy: number | null
	updatedAtMs: number
}

export interface StepParams {
	// Distance covered per tick at the configured speed (metres).
	stepMeters: number
	// Reported speed while moving (m/s); a held (arrived) tracker reports 0.
	speedMs: number
	// Random-walk bound around the spawn point (metres) when no route is assigned.
	wanderRadiusMeters: number
}

// Seed a fresh state from a discovered fake Tracker. A tracker provisioned without a
// spawn point (shouldn't happen for a fake, but the columns are nullable) starts at
// (0, 0) — the same fallback the original single-op driver used.
export function seedState(fake: DiscoveredFake): FakeState {
	const spawn = { lat: fake.spawnLat ?? 0, lon: fake.spawnLon ?? 0 }
	return {
		trackerId: fake.trackerId,
		operationId: fake.operationId,
		assetId: fake.assetId,
		secret: fake.secret,
		lat: spawn.lat,
		lon: spawn.lon,
		heading: Math.random() * 360,
		spawn,
		battery: 100,
		lastReportedAt: 0,
	}
}

// Align a fake's in-memory state onto a fresh manual placement before the next
// step, so an operator's map drag of a fake Moyen sticks instead of being overwritten by
// the driver's own simulation on the next tick. A placement counts as a manual override
// only when it carries the `setManualPosition` marker (`accuracy === null`) AND is
// strictly newer than this state's own last report (so the driver's just-written position
// never counts, and each successive drag re-triggers — User Story 6). Only `lat`/`lon`
// are adopted: `spawn` stays the wander anchor (the drag must not redefine the exercise
// zone — User Story 4) and `heading` is left for the next `stepState` to recompute
// naturally (toward the route, or continuing the walk — no snap). Returns whether it
// applied, for logging/tests. Pure and mutating in place, same seam as `stepState`.
export function applyManualOverride(
	state: FakeState,
	placement: ManualPlacement | undefined,
): boolean {
	if (!placement || placement.accuracy !== null) return false
	if (placement.updatedAtMs <= state.lastReportedAt) return false
	state.lat = placement.lat
	state.lon = placement.lon
	return true
}

// Reconcile the in-memory state against a fresh discovery (daemon mode's periodic
// re-discovery): keep every tracker still present (its accumulated position is preserved,
// never reset to spawn), seed newly-appeared trackers, and drop trackers that have
// vanished (deleted, or their operation closed and dropped out of the discovery). Returns
// a NEW map — the caller swaps it in — so a tracker deleted mid-run stops being animated
// and a new exercise is picked up without a restart.
export function reconcileTrackerStates(
	prev: Map<string, FakeState>,
	discovered: DiscoveredFake[],
): Map<string, FakeState> {
	const next = new Map<string, FakeState>()
	for (const fake of discovered) {
		const existing = prev.get(fake.trackerId)
		// Keep the existing (moved) state; only its identity/secret could have changed,
		// which for a given trackerId they won't — so preserve it verbatim.
		next.set(fake.trackerId, existing ?? seedState(fake))
	}
	return next
}

// One movement step for a single tracker. Mutates `state` in place (position + heading +
// a slow battery drain) and returns the speed to report: the configured cruising speed
// while moving, or 0 once it has arrived at its route's end (the server auto-arrives it at
// 50 m, so the fake just holds). With no assigned route it wanders within its spawn bound.
export function stepState(
	state: FakeState,
	geometry: RouteGeometry | undefined,
	params: StepParams,
): number {
	let speed = params.speedMs
	if (geometry) {
		const advance = advanceAlongRoute(geometry, state, params.stepMeters)
		state.lat = advance.lat
		state.lon = advance.lon
		state.heading = advance.heading
		if (advance.arrived) speed = 0
	} else {
		const walked = boundedRandomWalk({
			position: state,
			heading: state.heading,
			deltaMeters: params.stepMeters,
			spawn: state.spawn,
			radiusMeters: params.wanderRadiusMeters,
		})
		state.lat = walked.lat
		state.lon = walked.lon
		state.heading = walked.heading
	}

	// Slow, plausible battery drain (floored so it never hits empty mid-run).
	state.battery = Math.max(5, state.battery - 0.05)
	return speed
}
