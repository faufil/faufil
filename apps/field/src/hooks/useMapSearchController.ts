import type { IconName, RankedMapItem } from '@faufil/domain'
import type { CameraRef } from '@maplibre/maplibre-react-native'
import {
	type Dispatch,
	type RefObject,
	type SetStateAction,
	useCallback,
	useMemo,
	useRef,
	useState,
} from 'react'

import type { LocationReading } from '../lib/location/types'
import type { SearchEntity, SearchPlace } from '../lib/map-search-view'
import { type PoiCreationState, type PoiTypeOption, startFromPlace } from '../lib/poi-creation-flow'
import { mapColors } from '../theme/map-colors'
import { useBackPress } from './useBackPress'
import { useFlightOnceUnfollowed } from './useFlightOnceUnfollowed'

interface Props {
	operationId: string
	ownAssetId?: string // Left out of « Les plus proches »
	moyens:
		| {
				assetId: string
				assetName: string
				lat: number
				lon: number
				icon: IconName
				color: string
		  }[]
		| undefined
	poisWithCoords: { id: string; name: string; lat: number; lon: number; poiTypeId: string }[]
	poiTypeById: Map<string, { icon: IconName; color: string }>
	lastReading: LocationReading | null
	offline: boolean
	canCreatePoi: boolean
	cameraRef: RefObject<CameraRef | null>
	cameraFollowEnabled: boolean
	setCameraFollowEnabled: Dispatch<SetStateAction<boolean>>
	setSelectedPoiId: Dispatch<SetStateAction<string | null>>
	setSheetVisible: Dispatch<SetStateAction<boolean>>
	setSelectedAssetId: Dispatch<SetStateAction<string | null>>
	setAssetSheetVisible: Dispatch<SetStateAction<boolean>>
	flowPoiTypes: PoiTypeOption[]
	setPoiFlow: Dispatch<SetStateAction<PoiCreationState>>
}

export type ChosenPlace = RankedMapItem<SearchPlace>

// Everything MapSearchBar needs, but where it sits on screen.
export interface MapSearchController {
	operationId: string
	entities: SearchEntity[]
	ownAssetId?: string
	from: { lat: number; lon: number } | undefined
	offline: boolean
	canCreatePoi: boolean
	open: boolean
	chosenPlace: ChosenPlace | null
	onOpen: () => void
	onClose: () => void
	onSelectEntity: (entity: SearchEntity) => void
	onChoosePlace: (place: ChosenPlace) => void
	onClearPlace: () => void
	onAddPoiHere: (place: SearchPlace) => void
}

// An entity opens its sheet, a place gets a marker; closing restores follow.
export function useMapSearch(props: Props) {
	const { moyens, poisWithCoords, poiTypeById, lastReading, cameraRef } = props
	const { cameraFollowEnabled, setCameraFollowEnabled, flowPoiTypes, setPoiFlow } = props
	const [open, setOpen] = useState(false)
	const [chosenPlace, setChosenPlace] = useState<ChosenPlace | null>(null)
	const followBeforePlace = useRef<boolean | null>(null) // follow state, given back on close

	const entities = useMemo(
		() => buildSearchEntities(moyens, poisWithCoords, poiTypeById),
		[moyens, poisWithCoords, poiTypeById],
	)
	const lat = lastReading?.lat
	const lon = lastReading?.lon
	const from = useMemo(
		() => (lat !== undefined && lon !== undefined ? { lat, lon } : undefined),
		[lat, lon],
	)

	const flyTo = useFlightOnceUnfollowed(cameraRef, cameraFollowEnabled, setCameraFollowEnabled)
	const clearPlace = useCallback(() => {
		setChosenPlace(null)
		if (followBeforePlace.current) setCameraFollowEnabled(true)
		followBeforePlace.current = null
	}, [setCameraFollowEnabled])
	function close() {
		clearPlace()
		setOpen(false)
	}
	useBackPress(open, close) // Android back, like the search's back arrow

	const search: MapSearchController = {
		operationId: props.operationId,
		entities,
		ownAssetId: props.ownAssetId,
		from,
		offline: props.offline,
		canCreatePoi: props.canCreatePoi,
		open,
		chosenPlace,
		onOpen: () => setOpen(true),
		onClose: close,
		onSelectEntity: (entity) => {
			close()
			flyTo(entity)
			if (entity.kind === 'poi') {
				props.setSelectedPoiId(entity.id)
				props.setSheetVisible(true)
			} else {
				props.setSelectedAssetId(entity.id)
				props.setAssetSheetVisible(true)
			}
		},
		onChoosePlace: (place) => {
			if (followBeforePlace.current === null) followBeforePlace.current = cameraFollowEnabled
			setChosenPlace(place)
			flyTo(place.item)
		},
		onClearPlace: clearPlace,
		// A Type, then the « Nouveau POI » form; needs the creation right.
		onAddPoiHere: (place) => {
			if (flowPoiTypes.length === 0) return
			followBeforePlace.current = null
			setChosenPlace(null)
			setOpen(false)
			setPoiFlow(startFromPlace({ lat: place.lat, lon: place.lon }, place.name))
		},
	}
	return { search, searchPlace: chosenPlace?.item ?? null }
}

function buildSearchEntities(
	moyens: Props['moyens'],
	pois: Props['poisWithCoords'],
	poiTypeById: Props['poiTypeById'],
): SearchEntity[] {
	const fromMoyens: SearchEntity[] = (moyens ?? []).map((moyen) => ({
		kind: 'moyen',
		id: moyen.assetId,
		name: moyen.assetName,
		lat: moyen.lat,
		lon: moyen.lon,
		icon: moyen.icon,
		color: moyen.color,
	}))
	const fromPois: SearchEntity[] = pois.map((poi) => {
		const poiType = poiTypeById.get(poi.poiTypeId)
		return {
			kind: 'poi',
			id: poi.id,
			name: poi.name,
			lat: poi.lat,
			lon: poi.lon,
			icon: poiType?.icon ?? 'MapPin',
			color: poiType?.color ?? mapColors.untypedPoi,
		}
	})
	return [...fromMoyens, ...fromPois]
}
