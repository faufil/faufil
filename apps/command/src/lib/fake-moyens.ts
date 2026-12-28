// Pure logic behind the "Faux moyens" settings section, kept out of
// the React component so it can be unit-tested (apps/command has no component-test
// setup, only lib tests). The section itself just wires these to inputs and the
// tracker.* provisioning API.

import { type GeoPoint, spawnFakeTrackersInputSchema } from '@faufil/domain'

import { parseSpawnRadius } from './fake-moyens-center'

// The section is offered only where fake trackers can actually exist: an open TRAINING
// Operation (REAL is FORBIDDEN by the API, and a closed one refuses positions), and
// only to a manager (Admin/Editor — the same gate the API applies).
export function canManageFakeMoyens(op: { type: string; status: string }, canManage: boolean) {
	return op.type === 'TRAINING' && op.status !== 'CLOSED' && canManage
}

export interface SpawnFormFields {
	count: string
	// Placed on the map; null until it is known.
	center: GeoPoint | null
	radiusMeters: string
}

export interface SpawnFormValues {
	count: number
	centerLat: number
	centerLon: number
	radiusMeters: number
}

export type SpawnFormResult =
	| { ok: true; value: SpawnFormValues }
	| { ok: false; error: 'count' | 'center' | 'radius' }

// Validates the spawn form into the `tracker.spawnFakes` payload, with that procedure's own
// bounds (its schema) so the UI rejects bad input before the round-trip. The centre is
// range-checked.
export function parseSpawnForm(fields: SpawnFormFields): SpawnFormResult {
	const count = spawnFakeTrackersInputSchema.shape.count.safeParse(Number(fields.count))
	if (!count.success) return { ok: false, error: 'count' }

	const center = fields.center
	if (!center || Math.abs(center.lat) > 90 || Math.abs(center.lon) > 180) {
		return { ok: false, error: 'center' }
	}

	const radiusMeters = parseSpawnRadius(fields.radiusMeters)
	if (radiusMeters === null) return { ok: false, error: 'radius' }

	return {
		ok: true,
		value: { count: count.data, centerLat: center.lat, centerLon: center.lon, radiusMeters },
	}
}
