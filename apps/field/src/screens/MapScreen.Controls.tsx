import { Layers, Locate, MapPinPlus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import { MapReticle } from '../components/MapReticle'
import { MapSearchFab } from '../components/MapSearchBar'
import type { ScreenPoint } from '../lib/reticle-point'
import { useTheme } from '../theme'
import { useMapScreenStyles } from './MapScreen.styles'

interface ControlsProps {
	canCreatePoi: boolean
	onOpenSearch: () => void
	onOpenMapDisplay: () => void
	reticle: ScreenPoint | null
	onAddPoi: () => void
	controlsTop: number
	showCenterOnMeFab: boolean
	onCenterOnMe: () => void
}

// The map's buttons, the search and the reticle, out of MapScreen.Overlays so
// « Voir la zone » can take them off the zone in one place.
export function MapControls({
	canCreatePoi,
	onOpenSearch,
	onOpenMapDisplay,
	reticle,
	onAddPoi,
	controlsTop,
	showCenterOnMeFab,
	onCenterOnMe,
}: ControlsProps) {
	const styles = useMapScreenStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			{/* Navigation mode starts and stops from the destination card. */}
			{/* The map search, under « Affichage ». */}
			<MapSearchFab controlsTop={controlsTop} onOpen={onOpenSearch} />
			{/* Mirrors App PC's own top-left settings trigger
			   (operation-map.tsx), opposite the top-right navigation toggle so
			   neither ever collides with the other. */}
			<TouchableOpacity
				style={[styles.mapSettingsButton, { top: controlsTop }]}
				testID="map-settings-trigger"
				accessibilityRole="button"
				accessibilityLabel={t('field.map.settings')}
				onPress={onOpenMapDisplay}
			>
				<Layers size={18} color={colors.foreground} />
			</TouchableOpacity>
			{/* Over the markers and under the sheets, only while « Ajouter un POI » or
			    « Choisir sur la carte » is open: above the sheet, at the point aimed. */}
			{reticle && <MapReticle point={reticle} />}
			{/* bottom-left, opens « Ajouter un POI » (planche 2).
			   Hidden entirely rather than shown-disabled when `canCreatePoi` is false: a
			   control that would 403 on submit is not shown. */}
			{canCreatePoi && (
				<TouchableOpacity
					style={styles.createPoiFab}
					onPress={onAddPoi}
					accessibilityRole="button"
					accessibilityLabel={t('field.map.createPoi')}
					testID="map-add-poi"
				>
					<MapPinPlus size={24} color={colors.foreground} />
				</TouchableOpacity>
			)}
			{/* bottom-right, the corner the old create-POI FAB vacated.
			   Imperative `flyTo` via cameraRef (see handleCenterOnMe, in
			   MapScreen) rather than the declarative `center` prop, so it
			   re-centers even when the map hasn't received a fresh GPS fix since
			   the user last panned away. Hidden entirely rather than
			   shown-disabled when no position is known yet, same "don't show a
			   control that would silently no-op" precedent as the create-POI FAB
			   above. */}
			{showCenterOnMeFab && (
				<TouchableOpacity
					style={styles.centerOnMeFab}
					onPress={onCenterOnMe}
					accessibilityRole="button"
					accessibilityLabel={t('field.map.centerOnMe')}
				>
					<Locate size={22} color={colors.foreground} />
				</TouchableOpacity>
			)}
		</>
	)
}
