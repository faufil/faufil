import { formatDistanceMeters } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { resolveAssetStatusLabel } from '@/lib/asset-status-label'
import { filterPickerDestinations } from '@/lib/destination-picker-filter'
import { isRecent, rankDestinations, rankDispatchCandidates } from '@/lib/dispatch-choice-ranking'
import { useTRPC } from '@/lib/trpc'

// What « Dépêcher un Moyen » and « Envoyer vers un POI » show beside each name: status,
// Type and straight-line distance, nearest first. The positions, Statuts and Types come from
// queries the map and the workspace already hold under the same keys: no new request.

function usePositionOf(operationId: string, enabled = true) {
	const trpc = useTRPC()
	const { data: positions } = useQuery(
		trpc.position.listCurrent.queryOptions({ operationId }, { enabled }),
	)
	return (assetId: string) => positions?.find((p) => p.assetId === assetId)
}

function useFormatDistance() {
	const { i18n } = useTranslation()
	return (meters: number | null) =>
		meters === null ? undefined : formatDistanceMeters(meters, i18n.language)
}

const joinDetails = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')

export interface DispatchOption {
	id: string
	// « Bravo 2 · Disponible · 1,2 km », or the reason it was put at the end of the list.
	label: string
}

// « Dépêcher un Moyen » on an Alerte: every other Moyen, nearest to the one in Alerte first.
export function useDispatchOptions(
	operationId: string,
	targetAssetId: string,
	assets: { id: string; name: string; statusId?: string | null }[],
): DispatchOption[] {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const positionOf = usePositionOf(operationId)
	const formatDistance = useFormatDistance()
	const { data: statuses } = useQuery(trpc.assetStatus.list.queryOptions({ operationId }))
	const statusOf = (statusId: string | null | undefined) =>
		statuses?.find((status) => status.id === statusId)
	return rankDispatchCandidates({
		assets,
		targetAssetId,
		// Whatever its age: the last known point is where help goes.
		target: positionOf(targetAssetId) ?? null,
		positionOf,
		statusCodeOf: (asset) => statusOf(asset.statusId)?.code,
		now: Date.now(),
		locale: i18n.language,
	}).map(({ asset, distanceMeters, setAside }) => {
		const status = statusOf(asset.statusId)
		return {
			id: asset.id,
			label: joinDetails([
				asset.name,
				status ? resolveAssetStatusLabel(t, status) : undefined,
				setAside === 'noRecentPosition' ? t('workspace.alerts.noRecentPosition') : undefined,
				formatDistance(distanceMeters),
			]),
		}
	})
}

interface Named {
	id: string
	name: string
}

// « Envoyer vers un POI »: the picker's search (filterPickerDestinations), then each POI with
// its Type and each destination with its distance from the Moyen sent, nearest first. A group
// sent together has no single origin: no distance, and the order is by name.
export function usePickerDestinations<P extends Named & PoiPlace, A extends Named>(
	operationId: string,
	filter: {
		pois: P[] | undefined
		assets: A[] | undefined
		sentAssetIds: string[]
		search: string
	},
) {
	const { i18n } = useTranslation()
	const trpc = useTRPC()
	const open = filter.sentAssetIds.length > 0
	const positionOf = usePositionOf(operationId, open)
	const formatDistance = useFormatDistance()
	const { data: poiTypes } = useQuery(
		trpc.poiType.list.queryOptions({ operationId }, { enabled: open }),
	)
	const shown = filterPickerDestinations(filter)
	const now = Date.now()
	const recentPoint = (assetId: string | undefined) => {
		const position = assetId ? positionOf(assetId) : undefined
		return isRecent(position, now) ? position : null
	}
	const from = filter.sentAssetIds.length === 1 ? recentPoint(filter.sentAssetIds[0]) : null
	const typeName = (poi: P) => poiTypes?.find((type) => type.id === poi.poiTypeId)?.name
	const pois = rankDestinations(shown.pois, from, poiPoint, i18n.language).map((d) => ({
		...d,
		details: joinDetails([typeName(d.item), formatDistance(d.distanceMeters)]),
	}))
	const assets = rankDestinations(shown.assets, from, (a) => recentPoint(a.id), i18n.language)
	return {
		...shown,
		pois,
		assets: assets.map((d) => ({ ...d, details: joinDetails([formatDistance(d.distanceMeters)]) })),
	}
}

interface PoiPlace {
	poiTypeId?: string
	lat?: number | null
	lon?: number | null
}

function poiPoint(poi: PoiPlace) {
	return poi.lat != null && poi.lon != null ? { lat: poi.lat, lon: poi.lon } : null
}

// The name, then « Poste de secours · 1,2 km »: both in the button's accessible name.
export function DestinationLabel({ name, details }: { name: string; details: string }) {
	return (
		<>
			<span className="flex-1 truncate">{name}</span>
			{details && <span className="shrink-0 text-xs text-muted-foreground">{details}</span>}
		</>
	)
}
