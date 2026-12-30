import { useMutation } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useTRPC } from '@/lib/trpc'

import { useNow } from '../asset-row-secondary-line'
import { useDocumentVisible } from '../use-document-visible'
import { useOptionalOperationWorkspace } from '../workspace-context'
import {
	type AreaMinutes,
	areaProgress,
	areaRows,
	askedIds,
	checkAll,
	pickMinutes,
	toggleChecked,
} from './access-area-model'
import { type BetweenSources, shownBetweenAssets } from './between-sources'
import type { MeasureLabels } from './measure-labels'
import { type RunAccessAreas, useAccessAreaCalls } from './use-access-area-calls'
import { useBetweenSources } from './use-between-sources'

const NOOP = () => {}
const RING = { text: '', muted: false, ringed: true }
type Hover = { hoveredAssetId?: string | null; onHoverAsset?: (assetId: string | null) => void }

function useRunAccessAreas(operationId: string): RunAccessAreas {
	const trpc = useTRPC()
	const { mutateAsync } = useMutation(trpc.mapMeasure.accessAreas.mutationOptions())
	return useMemo(
		() => (input) => mutateAsync({ operationId, ...input }),
		[mutateAsync, operationId],
	)
}

// The « Zone d'accès » tab's state: the durations, the Moyens ticked (at opening, the
// Moyens selected), « Suivre les moyens », and what the map draws.
export function useAccessAreas(
	options: BetweenSources & Hover & { open: boolean; operationId: string },
) {
	const { open } = options
	const sources = useBetweenSources(options)
	const now = useNow()
	const visible = useDocumentVisible()
	const assets = useMemo(() => (open ? shownBetweenAssets(sources, now) : []), [open, sources, now])
	const [minutes, setMinutes] = useState<AreaMinutes[]>([15])
	const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
	const [follow, setFollow] = useState(true)
	const selected = useOptionalOperationWorkspace()?.selectedAssetIds
	const seed = useRef<ReadonlySet<string> | null>(null) // Asked for by a menu before the tab opens
	const [first, setFirst] = useState<ReadonlySet<string>>(new Set()) // Ticked at opening
	const checkAmong = (ids: ReadonlySet<string> | null | undefined) => {
		const ticked = checkAll(assets.filter((asset) => ids?.has(asset.id)))
		setChecked(ticked)
		setFirst(ticked)
	}
	// biome-ignore lint/correctness/useExhaustiveDependencies: only when the tab opens.
	useEffect(() => {
		if (open) checkAmong(seed.current ?? selected)
		seed.current = null
	}, [open])
	const shown = useRef(assets)
	shown.current = assets
	const toggle = useCallback(
		(id: string) => setChecked((current) => toggleChecked(current, id, shown.current)),
		[],
	)
	const assetIds = useMemo(() => askedIds(assets, checked), [assets, checked])
	const run = useRunAccessAreas(options.operationId)
	const { result, fresh } = useAccessAreaCalls({
		...{ enabled: open && visible, assets, assetIds, minutes, follow, run },
	})
	const rings = useMemo<MeasureLabels | null>(
		() => (open ? new Map(assetIds.map((id) => [id, RING])) : null),
		[open, assetIds],
	)
	const rows = useMemo(() => areaRows(assets, checked, result), [assets, checked, result])
	const hoveredAssetId = options.hoveredAssetId ?? null
	const single = assetIds.length === 1 ? assetIds[0] : undefined
	const hovered = hoveredAssetId && assetIds.includes(hoveredAssetId) ? hoveredAssetId : null
	return {
		...{ minutes, rows, first, progress: areaProgress(rows) },
		pickMinutes: (m: AreaMinutes) => setMinutes((current) => pickMinutes(current, m)),
		toggle, // Stable: a Moyen touched on the map ticks it, the markers keep their memo
		// From a menu or the selection bar: only these Moyens, and these durations if given.
		checkOnly: (ids: string[], durations?: AreaMinutes[]) => {
			if (durations) setMinutes(durations)
			if (open) checkAmong(new Set(ids))
			else seed.current = new Set(ids)
		},
		allChecked: assetIds.length > 0 && assetIds.length === checkAll(assets).size,
		checkAll: () => setChecked(checkAll(assets)),
		uncheckAll: () => setChecked(new Set()),
		...{ follow, setFollow },
		// The map's answer; `fresh`: it is for the Moyens and durations shown.
		...{ result, fresh },
		// The Moyen whose lines are drawn: alone, or hovered among several (its widest zone).
		...{ contourId: single ?? hovered, onlyLargest: !single },
		rings, // On the map, the Moyens ticked get a black ring
		...{ hoveredAssetId, now },
		onHoverAsset: options.onHoverAsset ?? NOOP,
	}
}

export type AccessAreas = ReturnType<typeof useAccessAreas>
