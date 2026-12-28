import type { Dispatch, SetStateAction } from 'react'

import type { CreateTourEntry } from '../components/CreateTourRow'
import type { PoiTourBuilder } from '../components/PoiTourActions'
import { TourBuilderSheet } from '../components/TourBuilderSheet'
import { useTourBuilder } from '../hooks/useTourBuilder'
import { IDLE, type PoiCreationState, openAddSheet } from '../lib/poi-creation-flow'

export interface MapTourBuilderArgs {
	operationId: string
	offline: boolean
	poiFlow: PoiCreationState
	setPoiFlow: Dispatch<SetStateAction<PoiCreationState>>
	// The POI sheet: « Commencer une tournée » closes it, and the builder waits behind it.
	sheetVisible: boolean
	setSheetVisible: Dispatch<SetStateAction<boolean>>
	// The map's controls make way for the sheet: its screen-reader action opens the search.
	onOpenSearch: () => void
}

// What « Ajouter un POI » needs from the builder (MapScreen.PoiCreation.tsx).
export interface PoiCreationTour {
	createTour: CreateTourEntry | null
	onPoiCreated: (poiId: string) => void
}

// « Nouvelle tournée » on the map: where its sheet shows, what a touched POI does, and
// the two doors in: « Créer une tournée » under the POI types, « Commencer une tournée » on a
// POI's sheet. Its sheet steps aside while a POI is placed or a POI's sheet is open.
export function useMapTourBuilder(
	args: MapTourBuilderArgs,
	tour: { shown: boolean; summary: string }, // the strip's « 3 points · 4,1 km · 2 h 15 »
) {
	const { poiFlow, setPoiFlow, setSheetVisible } = args
	const builder = useTourBuilder({ operationId: args.operationId, offline: args.offline })
	const placing = poiFlow.step !== 'idle'
	const visible = builder.open && !placing && !args.sheetVisible

	const poiSheet: PoiTourBuilder = builder.allowed
		? {
				open: builder.open,
				hasTour: builder.hasTour,
				start: (poiId) => {
					setSheetVisible(false)
					builder.start(poiId)
				},
				tap: (poiId) => {
					setSheetVisible(false)
					builder.tap(poiId)
				},
			}
		: null

	const poiCreation: PoiCreationTour = {
		createTour:
			builder.allowed && !builder.hasTour && !builder.open
				? {
						offline: builder.offline,
						onPress: () => {
							setPoiFlow(IDLE)
							builder.start()
						},
					}
				: null,
		onPoiCreated: builder.onPoiCreated,
	}

	return {
		visible,
		// True when its sheet, or the other reason given, hides the cards, controls and strip.
		hides: (otherwise: boolean) => visible || otherwise,
		poiSheet,
		poiCreation,
		// A POI touched on the map: a point of the Tournée while the sheet is open, else its sheet.
		onPoiPress: (poiId: string, openSheet: (poiId: string) => void) =>
			builder.open && !placing ? builder.tap(poiId) : openSheet(poiId),
		sheet: (
			<TourBuilderSheet
				visible={visible}
				builder={builder}
				summary={tour.shown ? tour.summary : ''}
				onPlaceNewPoint={() => setPoiFlow(openAddSheet())}
				onOpenSearch={args.onOpenSearch}
			/>
		),
	}
}
