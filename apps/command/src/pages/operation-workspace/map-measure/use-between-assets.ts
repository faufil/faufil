import { useMemo, useState } from 'react'

import { useNow } from '../asset-row-secondary-line'
import type { PoiRow } from '../dialogs'
import { useDocumentVisible } from '../use-document-visible'
import { type BetweenMode, betweenSummary, drawnPairs, linksFrom } from './between-assets-model'
import { type BetweenSources, shownBetweenAssets, useTravelTimesCalls } from './between-sources'
import { type AssetScope, inScope } from './measure-entries'
import type { MeasureLookup } from './measure-model'
import { useBetweenTravelTimes } from './use-between-travel-times'
import { useTowardTarget } from './use-toward-target'

const NOOP = () => {}
// The « Entre moyens » tab's state: the mode, the Moyens it counts, the nearest of
// each, and the lines of the Moyen hovered on the map or in a list.
export function useBetweenAssets(options: {
	open: boolean
	sources: BetweenSources
	hoveredAssetId?: string | null
	onHoverAsset?: (assetId: string | null) => void
	operationId: string
	// Toward a target: where a POI or a Moyen is, the server call, the selection.
	lookup: MeasureLookup
	pois: PoiRow[] | undefined
	onSelectAsset?: (assetId: string) => void
	scope?: AssetScope | null
}) {
	const { open, sources, scope = null } = options
	const { run, runToward } = useTravelTimesCalls(options.operationId)
	const hoveredAssetId = options.hoveredAssetId ?? null
	const [mode, setMode] = useState<BetweenMode>('crow')
	const now = useNow()
	const visible = useDocumentVisible()
	const assets = useMemo(
		() => (open ? inScope(shownBetweenAssets(sources, now), scope) : []),
		[open, sources, now, scope],
	)
	const toward = useTowardTarget({
		...{ open, visible, mode, assets },
		...{ lookup: options.lookup, pois: options.pois, run: runToward },
	})
	const enabled = open && visible && mode === 'travel' && toward.target.kind === 'all'
	const { matrix, tooMany } = useBetweenTravelTimes({ open, enabled, assets, run })
	const shownMatrix = mode === 'travel' ? matrix : null
	const summary = useMemo(
		() => betweenSummary(mode, assets, shownMatrix),
		[mode, assets, shownMatrix],
	)
	const pairs = useMemo(() => drawnPairs(assets), [assets])
	const hovered = useMemo(
		() => (hoveredAssetId ? linksFrom(mode, assets, shownMatrix, hoveredAssetId) : null),
		[mode, assets, shownMatrix, hoveredAssetId],
	)
	return {
		...{ mode, setMode, assets, scope },
		nearest: summary.nearest,
		pairs,
		// `null`: nothing hovered, every nearest line shows. Otherwise only these.
		hovered: hovered && hovered.length > 0 ? hovered : null,
		tooMany: mode === 'travel' && tooMany,
		...{ hoveredAssetId, toward, onHoverAsset: options.onHoverAsset ?? NOOP },
		onSelectAsset: options.onSelectAsset ?? NOOP,
		matrix: shownMatrix, // For the table
	}
}

export type BetweenAssets = ReturnType<typeof useBetweenAssets>
