import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'

import { alarmsByAsset } from '@/lib/moyen-alarm'
import { useTRPC } from '@/lib/trpc'

import type { AssetRowItemProps } from '../asset-row-item'
import type { AssetRow } from '../dialogs'
import type { useOperationWorkspace } from '../workspace-context'
import type { AssetSheetProps } from './asset-sheet'

// What a Moyen's sheet does outside itself: focus back to its row, the map's fade
// and the first pan to the Moyen.

// Map markers carry data-asset-id too: the list row is the one holding a control.
export function focusAssetRow(assetId: string) {
	const rows = document.querySelectorAll(`[data-asset-id="${CSS.escape(assetId)}"]`)
	const controls = Array.from(rows, (row) =>
		row.querySelector<HTMLElement>('button[aria-haspopup="menu"], input, button'),
	)
	controls.find(Boolean)?.focus()
}

// The other Moyens fade on the map, except those in Alerte; opening the sheet brings the
// Moyen into view when it is off screen, without changing the zoom.
export function useSheetMap(
	assetId: string,
	rowProps: AssetRowItemProps,
	assets: AssetRow[],
	ws: ReturnType<typeof useOperationWorkspace>,
	onFadeAssets: AssetSheetProps['onFadeAssets'],
	fadeSelf: boolean,
) {
	const trpc = useTRPC()
	const { data: alerts } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId: ws.operationId }),
		enabled: ws.canManageOps,
	})
	const alarmed = useMemo(() => alarmsByAsset(alerts ?? []), [alerts])
	useEffect(() => {
		// A past Trajet fades the Moyen's own marker too: it is no longer there.
		const faded = assets.filter((a) => (fadeSelf || a.id !== assetId) && !alarmed.has(a.id))
		onFadeAssets?.(new Set(faded.map((asset) => asset.id)))
		// Leaving Pilotage with the sheet open must not keep the other tabs' map faded.
		return () => onFadeAssets?.(new Set())
	}, [assets, assetId, alarmed, onFadeAssets, fadeSelf])

	const position = rowProps.asset.position
	const pannedFor = useRef<string | null>(null)
	// biome-ignore lint/correctness/useExhaustiveDependencies: once per Moyen, as soon as its position is known (a copied address opens before positions load).
	useEffect(() => {
		if (!position || pannedFor.current === assetId) return
		pannedFor.current = assetId
		ws.panMapTo({ lat: position.lat, lon: position.lon })
	}, [assetId, !!position])
}
