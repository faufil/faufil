import { generateId } from '@faufil/domain'
import type { MapRef } from '@maplibre/maplibre-react-native'
import { type Dispatch, type RefObject, type SetStateAction, useCallback, useState } from 'react'
import { Keyboard, type LayoutChangeEvent } from 'react-native'

import { AddPoiSheet } from '../components/AddPoiSheet'
import { CreatePoiFlowSheet } from '../components/CreatePoiFlowSheet'
import { useBarUnderMapSheetHeight } from '../components/MapSheetPortal'
import type { ListedPoiType } from '../components/PoiTypeList'
import { goBack, openAllTypes, showsAllTypes } from '../lib/add-poi-sheet'
import {
	type AimedPosition,
	type PoiCreationPayload,
	type PoiCreationState,
	cancel,
	chooseType,
	readyToCreate,
	requestTypeChange,
	setDangerous,
	setName,
} from '../lib/poi-creation-flow'
import { isAiming } from '../lib/poi-draft-marker'
import { type ScreenPoint, reticlePoint } from '../lib/reticle-point'
import type { PoiCreationTour } from './MapScreen.TourBuilder'

type Box = { y: number; height: number; width: number }

const EMPTY_BOX: Box = { y: 0, height: 0, width: 0 }

// Where the reticle is drawn, and the map coordinates under it. The reticle is laid
// out on the map's box, the sheet from the bottom of the screen: both are measured, so the
// part covering the map is known under the Tournée panel and the bar of the tabs.
export function usePoiAim({
	mapRef,
	aimedCenterRef,
	visibleTop,
}: {
	mapRef: RefObject<MapRef | null>
	aimedCenterRef: RefObject<AimedPosition>
	visibleTop: number
}) {
	const [root, setRoot] = useState(EMPTY_BOX)
	const [map, setMap] = useState(EMPTY_BOX)
	const [sheetHeight, setSheetHeight] = useState(0)
	const barHeight = useBarUnderMapSheetHeight()

	const measure = (set: Dispatch<SetStateAction<Box>>) => (event: LayoutChangeEvent) => {
		const { y, height, width } = event.nativeEvent.layout
		set({ y, height, width })
	}
	const belowMap = root.height - (map.y + map.height) + barHeight
	const point: ScreenPoint = reticlePoint({
		width: map.width,
		height: map.height,
		visibleTop,
		sheetHeight: Math.max(0, sheetHeight - belowMap),
	})

	// The point the reticle is drawn at, turned into coordinates by the map itself, so
	// zoom, rotation and tilt are all accounted for. The map's centre is only a fallback,
	// for a map that is not laid out yet.
	const aim = useCallback(async (): Promise<AimedPosition> => {
		try {
			const lngLat = await mapRef.current?.unproject([point.x, point.y])
			if (lngLat) return { lon: lngLat[0], lat: lngLat[1] }
		} catch {
			// Falls through to the last known centre.
		}
		return aimedCenterRef.current
	}, [mapRef, aimedCenterRef, point.x, point.y])

	return {
		onRootLayout: measure(setRoot),
		onMapLayout: measure(setMap),
		onSheetHeight: setSheetHeight,
		reticle: point,
		aim,
		// The map's height and the part of a sheet that hangs below it, for framing.
		mapArea: { height: map.height, width: map.width, belowMap },
	}
}

interface Props {
	poiFlow: PoiCreationState
	setPoiFlow: Dispatch<SetStateAction<PoiCreationState>>
	poiTypes: ListedPoiType[]
	isPending: boolean
	aim: () => Promise<AimedPosition>
	onSheetHeight: (height: number) => void
	// `clientId` is the POI's own id, minted before the first attempt.
	onSubmit: (clientId: string, payload: PoiCreationPayload, poiType: ListedPoiType) => void
	tour: PoiCreationTour
}

// The two sheets of a creation: « Ajouter un POI » (with « Tous les types »)
// while choosing, the form once a type is chosen. Nothing is written before « Créer ».
export function MapScreenPoiCreation({
	poiFlow,
	setPoiFlow,
	poiTypes,
	isPending,
	aim,
	onSheetHeight,
	onSubmit,
	tour,
}: Props) {
	const choosing = poiFlow.step === 'choosing-type' || poiFlow.step === 'changing-type'
	const filling = poiFlow.step === 'filling' ? poiFlow : null
	// The keyboard is closed while its field is still mounted: once it is gone,
	// Android can leave the keyboard open over the map.
	const leave = (next: SetStateAction<PoiCreationState>) => {
		Keyboard.dismiss()
		setPoiFlow(next)
	}
	const close = () => leave(cancel())

	async function select(poiType: ListedPoiType) {
		Keyboard.dismiss() // « Tous les types » has a search field.
		// Read once, at the tap: from then on the position is frozen in the flow state.
		// A type change, or the « Tous les types » list, already holds it: nothing to read.
		const aimed = isAiming(poiFlow) ? await aim() : { lat: 0, lon: 0 }
		setPoiFlow((state) => chooseType(state, poiType, aimed))
	}

	// Read before the taller list moves the reticle; its search keyboard would
	// move it again. While the list is open the reticle hides and a marker holds the point.
	async function openList() {
		const aimed = isAiming(poiFlow) ? await aim() : { lat: 0, lon: 0 }
		setPoiFlow((state) => openAllTypes(state, aimed))
	}

	return (
		<>
			<AddPoiSheet
				visible={choosing}
				changingType={poiFlow.step === 'changing-type'}
				showAllTypes={showsAllTypes(poiFlow)}
				poiTypes={poiTypes}
				onSelect={select}
				onOpenAllTypes={openList}
				onBack={() => leave(goBack)}
				onClose={close}
				onHeight={onSheetHeight}
				createTour={tour.createTour}
			/>
			<CreatePoiFlowSheet
				visible={filling !== null}
				poiType={filling?.poiType ?? null}
				name={filling?.name ?? ''}
				dangerous={filling?.dangerous ?? false}
				isPending={isPending}
				onChangeName={(next) => setPoiFlow((state) => setName(state, next))}
				onChangeDangerous={(next) => setPoiFlow((state) => setDangerous(state, next))}
				onRequestTypeChange={() => leave(requestTypeChange)}
				onSubmit={() => {
					const payload = readyToCreate(poiFlow)
					if (!payload || !filling) return
					const id = generateId()
					onSubmit(id, payload, filling.poiType)
					tour.onPoiCreated(id)
					// The provisional marker already stands where the POI goes; the sheet steps
					// aside so the result message (created, queued, failed) can be seen.
					close()
				}}
				onClose={close}
			/>
		</>
	)
}
