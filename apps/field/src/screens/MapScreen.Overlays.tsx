import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { useChooseAsset } from '../components/ChooseAssetProvider'
import { MapDisplaySheet, type MapDisplaySheetProps } from '../components/MapDisplaySheet'
import { Text } from '../components/Text'
import type { ScreenPoint } from '../lib/reticle-point'
import type { ScaleBarInfo } from '../lib/scale-bar'
import { useTheme } from '../theme'
import { MapControls } from './MapScreen.Controls'
import { MapScreenMessages } from './MapScreen.Messages'
import { useMapScreenStyles } from './MapScreen.styles'

interface Props {
	locatingStatus: { spinner: boolean; text: string } | null
	showRouteNotice: boolean
	onDismissRouteNotice: () => void
	isMyRouteComputing: boolean
	scaleBar: ScaleBarInfo | null
	canCreatePoi: boolean
	// The search itself opens in the top row (MapScreen.TopChrome).
	onOpenSearch: () => void
	onOpenMapDisplay: () => void // « Affichage de la carte », then its sheet
	mapDisplay: MapDisplaySheetProps
	// Where to draw the reticle, or null outside « Ajouter un POI ».
	reticle: ScreenPoint | null
	onAddPoi: () => void
	showCenterOnMeFab: boolean
	onCenterOnMe: () => void
	hasEverHadResolvableFraming: boolean
	// « Partir en solo » or « Choisir un moyen », bottom centre.
	soloSlot?: ReactNode
	// Top of the round-control column, under the top row and its cards.
	controlsTop: number
	// « Voir la zone » keeps the map buttons and the search off the zone.
	hideControls?: boolean
	// Stacked with the passing messages, never on them.
	outsideZone?: ReactNode
}

// The map's own overlay stack, extracted out of MapScreen's JSX.
export function MapScreenOverlays({
	locatingStatus,
	showRouteNotice,
	onDismissRouteNotice,
	isMyRouteComputing,
	scaleBar,
	canCreatePoi,
	onOpenSearch,
	onOpenMapDisplay,
	mapDisplay,
	reticle,
	onAddPoi,
	showCenterOnMeFab,
	onCenterOnMe,
	hasEverHadResolvableFraming,
	soloSlot,
	controlsTop,
	hideControls = false,
	outsideZone,
}: Props) {
	const styles = useMapScreenStyles()
	const { colors } = useTheme()
	const { noAsset } = useChooseAsset() // The slot's prompt replaces the pill
	return (
		<>
			<MapScreenMessages
				locatingStatus={noAsset ? null : locatingStatus}
				showRouteNotice={showRouteNotice}
				onDismissRouteNotice={onDismissRouteNotice}
				isMyRouteComputing={isMyRouteComputing}
				outsideZone={outsideZone}
			/>
			{scaleBar && (
				<View style={styles.scaleBarContainer} testID="map-scale-bar" pointerEvents="none">
					<View style={[styles.scaleBarTrack, { width: scaleBar.widthPx }]} />
					<Text style={styles.scaleBarLabel}>{scaleBar.label}</Text>
				</View>
			)}
			{!hideControls && (
				<MapControls
					{...{ canCreatePoi, onOpenSearch, onOpenMapDisplay, reticle, onAddPoi, controlsTop }}
					{...{ showCenterOnMeFab, onCenterOnMe }}
				/>
			)}
			{!noAsset && !hideControls && soloSlot}
			<MapDisplaySheet {...mapDisplay} />
			{/* Hides MapLibre's (0, 0) world view until there is something to frame:
			opaque and `pointerEvents="auto"`, same message as the pill. */}
			{!hasEverHadResolvableFraming && locatingStatus && (
				<View
					style={styles.overlayFullScreen}
					pointerEvents="auto"
					testID="map-acquisition-placeholder"
				>
					{locatingStatus.spinner && <ActivityIndicator color={colors.primary} />}
					<Text style={styles.overlayText}>{locatingStatus.text}</Text>
				</View>
			)}
			{noAsset && !hideControls && soloSlot}
		</>
	)
}
