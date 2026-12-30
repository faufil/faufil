import { assetPositionHistory, assetPositions, db, lte } from '@faufil/db'
import { type SetManualPositionInput, generateId } from '@faufil/domain'

import { assertManualPositionAccepted } from './manual-position-checks'
import { assertNotCapturedAfterClosure, resolveOperationClosedAt } from './operation-ingest-window'

// Manual placement (map drag, « Placer par coordonnées », a deposited record): `accuracy: null`,
// no GPS; the crew's next `report` replaces it. A CLOSED Operation refuses it.
// It keeps its reading time; one older than the Moyen's only enters the trail (`saved` null).
export async function writeManualPosition({
	capturedAt: sentAt,
	source = 'map',
	relayedRecordId = null, // A record deposited for a teammate: its Origine
	...placement
}: SetManualPositionInput & { relayedRecordId?: string | null }) {
	const capturedAt = sentAt ?? new Date()
	await assertManualPositionAccepted(placement.assetId, capturedAt, source)
	assertNotCapturedAfterClosure(await resolveOperationClosedAt(placement.operationId), [capturedAt])

	const row = {
		...placement,
		accuracy: null,
		heading: null,
		speed: null,
		lastCapturedAt: capturedAt,
		relayedRecordId,
	}
	// Time check in the upsert, so a GPS reading landing meanwhile survives. Only a sent time is
	// checked: GPS may run 5 min ahead of the server; a map drag always moves the Moyen.
	const [saved] = await db
		.insert(assetPositions)
		.values(row)
		.onConflictDoUpdate({
			target: assetPositions.assetId,
			set: row,
			setWhere: sentAt ? lte(assetPositions.lastCapturedAt, sentAt) : undefined,
		})
		.returning()

	// A manual point enters the trail unmarked like any other.
	await db
		.insert(assetPositionHistory)
		.values({ id: generateId(), ...placement, heading: null, speed: null, capturedAt })
	return { saved: saved ?? null, capturedAt, source }
}
