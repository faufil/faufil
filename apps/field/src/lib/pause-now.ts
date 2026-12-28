import { generateId } from '@faufil/domain'

import type { StatusRow } from './leave-operation'
import type { AssetSetStatusEntry } from './poi-outbox'

// "Me mettre en pause" and "Arrêter Faufil" (ProfileScreen's
// new exit doors) both perform the exact same pause AssetScreen's status drawer already
// does when "Indisponible" is picked (its own `submitStatusById`): a local, immediate,
// offline-safe cut (`cutEmissionNow`, décision 1) plus a queued status write
// (`outbox.submit`). Extracted here, pure and side-effect-explicit like
// leave-operation.ts's own helpers, so every call site shares the one "which status is
// unavailable" lookup and the one ordering — cut first, queue second, and the queue is
// never awaited by the caller (décision 4: what protects the phone's carrier never waits
// on what informs the PC).
//
// Returns whether a target status was found (whether anything happened): a defensive
// `false` for a catalog with no `unavailable` row, which every seeded catalog has.
export function pauseAsset(params: {
	statuses: ReadonlyArray<StatusRow> | undefined
	operationId: string
	cutEmissionNow: () => void
	submitStatus: (entry: AssetSetStatusEntry) => void
}): boolean {
	const target = params.statuses?.find((status) => status.code === 'unavailable')
	if (!target) return false
	params.cutEmissionNow()
	params.submitStatus({
		id: generateId(),
		kind: 'asset-set-status',
		operationId: params.operationId,
		statusId: target.id,
		pause: true,
		createdAt: Date.now(),
		status: 'pending',
		attempts: 0,
	})
	return true
}
