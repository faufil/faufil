import { useLocation, useNavigate } from '@tanstack/react-router'

import type { MapPoint } from '../use-map-locate'
import { phoneFrame, workspaceSegment } from './phone-tabs'

type ShowOnMap = (assetId: string, point: MapPoint | null) => void

// « Voir » on a phone: a full-screen tab (Messages, Journal, Fichiers, Plus)
// hides the map, so Pilotage opens first. The map stays mounted behind those tabs, so it still
// flies to the Moyen. Paramètres and the Rejeu are left to `showOnMap`, which already leaves them.
export function usePhoneShowOnMap(operationId: string, showOnMap: ShowOnMap): ShowOnMap {
	const navigate = useNavigate()
	const pathname = useLocation({ select: (location) => location.pathname })
	return (assetId, point) => {
		showOnMap(assetId, point)
		if (phoneFrame(workspaceSegment(pathname)) !== 'full') return
		navigate({ to: '/operations/$operationId/equipes', params: { operationId } })
	}
}
