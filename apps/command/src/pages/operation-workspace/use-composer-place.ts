import { useQuery } from '@tanstack/react-query'
import { type RefObject, useMemo } from 'react'

import type { MessageLocation } from '@faufil/domain'

import { useTRPC } from '@/lib/trpc'

import type { AssetRow } from './dialogs'
import { type MessageDrafts, readDraft } from './message-drafts'
import { type PlaceAsset, type PlacePoi, pointLocation } from './message-place-options'
import type { ThreadTarget } from './messages-panel-helpers'
import type { AssetPositionRow } from './messages-row-types'
import { useOptionalOperationWorkspace } from './workspace-context'

// What the composer's « Joindre un lieu » needs: the open fil's place, where to read what can
// be joined (once the list opens), where distances start, and « Choisir sur la carte ».
export interface ComposerPlace {
	location: MessageLocation | null
	setLocation: (location: MessageLocation | null) => void
	operationId: string
	assetRows: readonly AssetRow[]
	positionByAssetId: ReadonlyMap<string, AssetPositionRow>
	origin: { assetId: string; point: { lat: number; lon: number } | null } | null
	pickOnMap?: () => void
}

// The same queries and keys as the workspace: read from its cache, no request added.
export function usePlaceSources({
	operationId,
	assetRows: assets,
	positionByAssetId,
}: Pick<ComposerPlace, 'operationId' | 'assetRows' | 'positionByAssetId'>): {
	pois: PlacePoi[]
	assets: PlaceAsset[]
} {
	const trpc = useTRPC()
	const input = { operationId }
	const { data: pois } = useQuery(trpc.poi.list.queryOptions(input))
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions(input))
	const { data: assetTypes } = useQuery(trpc.assetType.list.queryOptions(input))
	const { data: statuses } = useQuery(trpc.assetStatus.list.queryOptions(input))
	return useMemo(() => {
		const poiIcon = new Map((poiTypes ?? []).map((type) => [type.id, type.icon]))
		const assetIcon = new Map((assetTypes ?? []).map((type) => [type.id, type.icon]))
		const paused = new Set(
			(statuses ?? []).filter((s) => s.code === 'unavailable').map((status) => status.id),
		)
		const placePois: PlacePoi[] = (pois ?? []).map((poi) => ({
			...{ id: poi.id, name: poi.name, lat: poi.lat, lon: poi.lon },
			icon: poiIcon.get(poi.poiTypeId) ?? null,
		}))
		const placeAssets: PlaceAsset[] = assets.map((asset) => {
			const position = positionByAssetId.get(asset.id)
			return {
				...{ id: asset.id, name: asset.name, paused: paused.has(asset.statusId) },
				icon: assetIcon.get(asset.assetTypeId) ?? null,
				position: position
					? {
							...{ lat: position.lat, lon: position.lon },
							at: new Date(position.lastCapturedAt).toISOString(),
						}
					: null,
			}
		})
		return { pois: placePois, assets: placeAssets }
	}, [pois, poiTypes, assetTypes, statuses, assets, positionByAssetId])
}

// `leaveForMap` shows the map when the panel hides it (a phone, a folded map); `comeBack`
// returns to the fil once a point is chosen or the choice abandoned, by default reopening it
// after `leaveForMap`, or focusing the field when the map was in view.
export function useComposerPlace(options: {
	operationId: string
	assets: readonly AssetRow[]
	positionByAssetId: ReadonlyMap<string, AssetPositionRow>
	drafts: MessageDrafts
	target: ThreadTarget | null
	composerRef: RefObject<HTMLTextAreaElement | null>
	leaveForMap?: () => void
	nav?: { goToMap: () => void; back: () => void } // A phone: Pilotage, then back to the fil
}): ComposerPlace {
	const { drafts, target, composerRef, nav } = options
	const leaveForMap = options.leaveForMap ?? nav?.goToMap
	const workspace = useOptionalOperationWorkspace()
	const mapPointPick = target ? workspace?.mapPointPick : undefined
	const setLocation = (location: MessageLocation | null) => {
		if (target) drafts.setDraft(target, (draft) => ({ ...draft, location }))
	}
	const assetId = target?.targetType === 'asset' ? target.targetAssetId : null
	const position = assetId ? options.positionByAssetId.get(assetId) : undefined
	const reopen = workspace && target && (() => workspace.openMessageThread(target))
	const focus = () => composerRef.current?.focus()
	const comeBack = nav?.back ?? (leaveForMap && reopen ? reopen : focus)
	return {
		operationId: options.operationId,
		assetRows: options.assets,
		positionByAssetId: options.positionByAssetId,
		location: target ? readDraft(drafts.drafts, target).location : null,
		setLocation,
		origin: assetId
			? { assetId, point: position ? { lat: position.lat, lon: position.lon } : null }
			: null,
		pickOnMap: mapPointPick
			? () => {
					leaveForMap?.()
					mapPointPick.start({
						onPick: (point) => {
							setLocation(pointLocation(point))
							comeBack()
						},
						onCancel: comeBack,
					})
				}
			: undefined,
	}
}
