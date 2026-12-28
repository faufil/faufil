import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import type { AssetTypeRow, PoiTypeRow } from '@/components/type-dialogs'

import type { AssetRow, AssetStatusRow } from './operation-map-types'

type UseMapQuickCreateParams = {
	operationId: string
	// null on a read-only Operation (no owning Organization) — see
	// OperationMapProps' own comment on organizationId.
	organizationId: string | null
	statuses: AssetStatusRow[]
	assetTypes: AssetTypeRow[]
	poiTypes: PoiTypeRow[]
	createAsset: {
		mutate: (
			input: {
				operationId: string
				organizationId: string
				name: string
				statusId: string
				assetTypeId: string
			},
			options: { onSuccess: (created: AssetRow) => void },
		) => void
	}
	createPoi: {
		mutate: (input: {
			operationId: string
			name: string
			poiTypeId: string
			lat: number
			lon: number
		}) => void
	}
	setManualPositionMutate: (input: {
		operationId: string
		assetId: string
		lat: number
		lon: number
	}) => void
	onEditAsset: (asset: AssetRow) => void
}

// The blank-map context menu's "Créer un moyen/POI ici" and the search
// bar's "Ajouter en POI" all drop a fresh entity at a point the map
// already knows (a right-click, or a geocoded place), then hand off to the
// same edit dialog the panels' own creation tools open. This hook only owns
// that point-to-mutation wiring — the mutations themselves stay defined in
// operation-map.tsx, same convention as setManualPosition/updatePoi there.
export function useMapQuickCreate({
	operationId,
	organizationId,
	statuses,
	assetTypes,
	poiTypes,
	createAsset,
	createPoi,
	setManualPositionMutate,
	onEditAsset,
}: UseMapQuickCreateParams) {
	const { t } = useTranslation()

	// Blank-map context menu's "Créer un moyen ici" — mirrors CreateAssetDialog's own
	// defaultValues (first available type/status, no Team), then drops the fresh Asset
	// at the right-clicked point and opens EditAssetDialog for the rest (name, etc.).
	const createAssetAt = useCallback(
		(lat: number, lon: number) => {
			if (!organizationId) return
			const statusId = statuses[0]?.id
			const assetTypeId = assetTypes[0]?.id
			if (!statusId || !assetTypeId) return
			createAsset.mutate(
				{
					operationId,
					organizationId,
					name: t('assets.newAssetName'),
					statusId,
					assetTypeId,
				},
				{
					onSuccess: (created) => {
						setManualPositionMutate({ operationId, assetId: created.id, lat, lon })
						onEditAsset(created)
					},
				},
			)
		},
		[
			organizationId,
			statuses,
			assetTypes,
			operationId,
			t,
			createAsset.mutate,
			setManualPositionMutate,
			onEditAsset,
		],
	)

	// Blank-map context menu's "Créer un POI ici" — same create-then-edit flow as the
	// POI panel's own "Point" tool (handlePlacePoint), just dropped at the right-clicked
	// spot instead of DEFAULT_MAP_CENTER.
	const createPoiAt = useCallback(
		(lat: number, lon: number) => {
			const poiTypeId = poiTypes[0]?.id
			if (!poiTypeId) return
			createPoi.mutate({
				operationId,
				name: t('workspace.poi.newPointName'),
				poiTypeId,
				lat,
				lon,
			})
		},
		[poiTypes, operationId, t, createPoi.mutate],
	)

	// The map search bar's "Ajouter en POI": the same create-then-edit flow as
	// createPoiAt, but naming the POI after the geocoded place rather than the generic
	// default.
	const createPlaceAsPoi = useCallback(
		(name: string, lat: number, lon: number) => {
			const poiTypeId = poiTypes[0]?.id
			if (!poiTypeId) return
			createPoi.mutate({ operationId, name, poiTypeId, lat, lon })
		},
		[poiTypes, operationId, createPoi.mutate],
	)

	return { createAssetAt, createPoiAt, createPlaceAsPoi }
}
