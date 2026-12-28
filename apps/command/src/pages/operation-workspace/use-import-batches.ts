import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import {
	cleanHiddenImportBatchIds,
	loadHiddenImportBatchIds,
	persistHiddenImportBatchIds,
} from '@/lib/import-batch-preferences'
import { useTRPC } from '@/lib/trpc'

export interface ImportBatchPopoverRow {
	id: string
	name: string
	sourceFilename: string
	format: 'geojson' | 'kml'
	poiCount: number
	zoneCount: number
	// Wire-serialized (RouterOutputs, not the Zod-inferred domain type) — a
	// plain string, truthy-checked, never parsed here.
	archivedAt: string | null
	// The local-only "masqué" state, distinct from `archivedAt`
	// (shared/in-base). Meaningless for an archived lot (already hidden from
	// everyone) — the popover doesn't render the eye for those rows.
	hiddenLocally: boolean
}

// The Calques popover's "Lots importés" section: the same
// catalog+local-preference join `useMapReferenceLayers` does for Calques de
// référence, applied to Lots d'import (masquage local) instead of active/
// opacity (never synced).
export function useImportBatches({
	operationId,
	currentUserId,
	enabled = true, // Off until the Operation itself answered
}: { operationId: string; currentUserId: string | undefined; enabled?: boolean }) {
	const trpc = useTRPC()
	const { data: batches } = useQuery(
		trpc.importBatch.list.queryOptions({ operationId }, { enabled }),
	)

	const [hiddenIds, setHiddenIds] = useState<string[]>(() =>
		currentUserId ? loadHiddenImportBatchIds(window.localStorage, currentUserId, operationId) : [],
	)

	useEffect(() => {
		if (!currentUserId) return
		setHiddenIds(loadHiddenImportBatchIds(window.localStorage, currentUserId, operationId))
	}, [currentUserId, operationId])

	useEffect(() => {
		if (!batches || !currentUserId) return
		const knownIds = new Set(batches.map((batch) => batch.id))
		setHiddenIds((current) => {
			const cleaned = cleanHiddenImportBatchIds(current, knownIds)
			if (cleaned !== current) {
				persistHiddenImportBatchIds(window.localStorage, currentUserId, operationId, cleaned)
			}
			return cleaned
		})
	}, [batches, currentUserId, operationId])

	function toggleHidden(batchId: string) {
		setHiddenIds((current) => {
			const next = current.includes(batchId)
				? current.filter((id) => id !== batchId)
				: [...current, batchId]
			if (currentUserId)
				persistHiddenImportBatchIds(window.localStorage, currentUserId, operationId, next)
			return next
		})
	}

	const rows: ImportBatchPopoverRow[] = (batches ?? []).map((batch) => ({
		id: batch.id,
		name: batch.name,
		sourceFilename: batch.sourceFilename,
		format: batch.format,
		poiCount: batch.poiCount,
		zoneCount: batch.zoneCount,
		archivedAt: batch.archivedAt,
		hiddenLocally: hiddenIds.includes(batch.id),
	}))

	const activeRows = rows.filter((row) => !row.archivedAt)

	return {
		activeRows,
		archivedRows: rows.filter((row) => row.archivedAt),
		visibleActiveCount: activeRows.filter((row) => !row.hiddenLocally).length,
		// /§7 — the map's own entity layers filter on this set
		// (see use-import-batch-map-filter.ts); the panels never do.
		hiddenBatchIds: new Set(activeRows.filter((row) => row.hiddenLocally).map((row) => row.id)),
		toggleHidden,
	}
}
