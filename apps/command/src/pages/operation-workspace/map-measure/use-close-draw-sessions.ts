import { useCallback } from 'react'

import { useOptionalOperationWorkspace } from '../workspace-context'

type DrawSetters = {
	onDrawModeChange: (active: boolean) => void
	onDrawPerimeterModeChange: (active: boolean) => void
	setEditingZoneId: (id: string | null) => void
}

// Opening « Mesurer » closes a Zone, Périmètre or Calque drawing.
export function useCloseDrawSessions(setters: DrawSetters): () => void {
	const layerWorkspace = useOptionalOperationWorkspace()?.layerWorkspace
	const { onDrawModeChange, onDrawPerimeterModeChange, setEditingZoneId } = setters
	return useCallback(() => {
		onDrawModeChange(false)
		onDrawPerimeterModeChange(false)
		setEditingZoneId(null)
		layerWorkspace?.setDrawTool(null)
		layerWorkspace?.setEditingShapeId(null)
	}, [onDrawModeChange, onDrawPerimeterModeChange, setEditingZoneId, layerWorkspace])
}
