import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'

import { useOpenAssetSheet } from '../asset-sheet/use-asset-sheet-route'
import type { WorkspaceLayout } from './phone-layout'

// On a phone, touching a Moyen opens its sheet; « Sélectionner » enters a
// mode of its own, with boxes. The mode is `?select=true` on Pilotage: pushed on the history, so
// the browser's back button leaves it without leaving the Operation. Leaving it, by any way,
// empties the selection. The desktop has no such parameter: a click on the card selects.
export function usePhoneSelectionMode({
	operationId,
	layout,
	clearSelection,
}: {
	operationId: string
	layout: WorkspaceLayout
	clearSelection: () => void
}) {
	const navigate = useNavigate()
	const param = useSearch({ strict: false, select: (search) => search.select === true })
	const selecting = layout === 'phone' && param
	const setMode = (select: true | undefined, replace: boolean) =>
		navigate({
			to: '/operations/$operationId/equipes',
			params: { operationId },
			search: (prev) => ({ ...prev, select, asset: undefined, tab: undefined, person: undefined }),
			replace,
		})

	const wasSelecting = useRef(selecting)
	useEffect(() => {
		if (wasSelecting.current && !selecting) clearSelection()
		wasSelecting.current = selecting
	}, [selecting, clearSelection])

	return {
		selecting,
		start: () => setMode(true, false),
		finish: () => setMode(undefined, true),
	}
}

export type PhoneSelectionMode = ReturnType<typeof usePhoneSelectionMode>

/** What touching a Moyen does: open its sheet, or tick it while selecting (desktop: select). */
export function useMoyenTouch({
	operationId,
	layout,
	selecting,
	toggleSelection,
}: {
	operationId: string
	layout: WorkspaceLayout
	selecting: boolean
	toggleSelection: (assetId: string) => void
}): (assetId: string) => void {
	const openSheet = useOpenAssetSheet(operationId)
	if (layout === 'desktop' || selecting) return toggleSelection
	return (assetId) => openSheet(assetId)
}
