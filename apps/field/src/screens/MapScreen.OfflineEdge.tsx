import type { CameraRef } from '@maplibre/maplibre-react-native'
import { ChevronUp } from 'lucide-react-native'
import {
	type Dispatch,
	type RefObject,
	type SetStateAction,
	useEffect,
	useMemo,
	useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { StyleSheet, TouchableOpacity, View } from 'react-native'

import { Text } from '../components/Text'
import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { MAP_EDGE_PX, MAP_MESSAGES_BOTTOM_PX, mapCardsTop } from '../lib/map-chrome-layout'
import { distanceToZoneLabel } from '../lib/offline-map-zone'
import {
	type MapViewport,
	edgeLabelPoint,
	viewPlacement,
	zoneDirectionDegrees,
} from '../lib/offline-zone-edge'
import type { Bounds } from '../lib/offline-zone-geometry'
import { fontFamily, shadow, useTheme } from '../theme'
import type { OfflineZoneInk } from '../theme/offline-zone-ink'
import { MapScreenOfflineEdgeLayers } from './MapScreen.OfflineEdgeLayers'

const FRAME_DURATION_MS = 400

export interface OfflineEdgeArgs {
	// The complete Pack's bounds while the Liaison is lost, null otherwise.
	edge: Bounds | null
	// The view as the last map move left it, null until the map reports one.
	viewport: MapViewport | null
	navigationMode: boolean
	cameraRef: RefObject<CameraRef | null>
	cameraFollowEnabled: boolean
	setCameraFollowEnabled: Dispatch<SetStateAction<boolean>>
	safeTop: number
	// The map's size, and how far a sheet reaches below it (tab bar, banner under the map):
	// a sheet only hides its own height minus that part.
	mapArea: { width: number; height: number; belowMap: number }
	ink: OfflineZoneInk
}

interface Outside {
	distance: string
	direction: number
}

// Read from the view the last move left, so it runs once a move ends, not on every frame.
function useEdgeView(
	edge: Bounds | null,
	viewport: MapViewport | null,
	{ width, height }: { width: number; height: number },
) {
	const { language } = useTranslation().i18n
	return useMemo(() => {
		if (!edge || !viewport || width === 0 || height === 0) return null
		const size = { width, height }
		const placement = viewPlacement(viewport, size, edge)
		const [lon, lat] = viewport.center
		const outside: Outside | null =
			placement === 'outside'
				? {
						distance: distanceToZoneLabel({ lat, lon }, edge, language) ?? '',
						direction: zoneDirectionDegrees(viewport, edge),
					}
				: null
		const labelAt = placement === 'straddling' ? edgeLabelPoint(viewport, size, edge) : null
		return { outside, labelAt }
	}, [edge, viewport, width, height, language])
}

// Without network, where the offline map ends: its limit on the usual map
// (maquette 2615, 05) and, once the view leaves it, « Hors de la carte téléchargée » with a
// button back to it (06). « Voir la zone » takes over the map while it is open.
export function useOfflineEdge(args: OfflineEdgeArgs, zoneOpen: boolean) {
	const { edge, viewport, navigationMode, cameraRef, cameraFollowEnabled, safeTop } = args
	const { t } = useTranslation()
	const view = useEdgeView(edge, viewport, args.mapArea)
	const [framing, setFraming] = useState(false)
	const shown = edge !== null && !zoneOpen
	// The message and its button would cover the instruction while navigating.
	const outside = shown && !navigationMode ? (view?.outside ?? null) : null

	// Said once by the screen reader (Android reads it from the live region below).
	useAnnounceOnAppear(outside ? t('field.map.offline.zone.outside') : null)

	// Like a pan by hand, framing stops the follow, and waits for it to stop: a follow stop
	// would cut the move short.
	useEffect(() => {
		if (!framing || cameraFollowEnabled || !edge) return
		setFraming(false)
		const top = mapCardsTop(safeTop)
		cameraRef.current?.fitBounds([edge.west, edge.south, edge.east, edge.north], {
			padding: {
				top,
				bottom: MAP_MESSAGES_BOTTOM_PX,
				left: MAP_EDGE_PX * 2,
				right: MAP_EDGE_PX * 2,
			},
			duration: FRAME_DURATION_MS,
		})
	}, [framing, cameraFollowEnabled, edge, safeTop, cameraRef])

	function goToZone() {
		args.setCameraFollowEnabled(false)
		setFraming(true)
	}

	return {
		layers: edge && !zoneOpen && (
			<MapScreenOfflineEdgeLayers bounds={edge} labelAt={view?.labelAt ?? null} ink={args.ink} />
		),
		overlay: outside && <OutsideZone {...outside} onPress={goToZone} />,
	}
}

function OutsideZone({ distance, direction, onPress }: Outside & { onPress: () => void }) {
	const { t } = useTranslation()
	const { colors } = useTheme()
	return (
		<View style={styles.root} pointerEvents="box-none" testID="offline-edge-outside">
			<View
				style={[styles.message, { backgroundColor: colors.foreground }]}
				accessibilityLiveRegion="polite"
			>
				<Text style={[styles.messageText, { color: colors.background }]}>
					{t('field.map.offline.zone.outside')}
				</Text>
			</View>
			<TouchableOpacity
				style={[styles.button, { backgroundColor: colors.card }]}
				onPress={onPress}
				accessibilityRole="button"
				accessibilityLabel={t('field.map.offline.zone.goToLabel', { distance })}
				testID="offline-edge-go-to-zone"
			>
				<View style={{ transform: [{ rotate: `${direction}deg` }] }} testID="offline-edge-arrow">
					<ChevronUp size={22} color={colors.primary} strokeWidth={2.5} />
				</View>
				<Text style={[styles.buttonText, { color: colors.foreground }]}>
					{t('field.map.offline.zone.goTo', { distance })}
				</Text>
			</TouchableOpacity>
		</View>
	)
}

const styles = StyleSheet.create({
	// Inside the passing messages' column (MapScreen.Messages), which places it.
	root: { alignSelf: 'stretch', alignItems: 'center', gap: 12 },
	message: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 8, maxWidth: '100%' },
	messageText: { fontSize: 16, fontFamily: fontFamily.bold, textAlign: 'center' },
	button: {
		minHeight: 48,
		paddingVertical: 10,
		paddingLeft: 16,
		paddingRight: 20,
		borderRadius: 24,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		maxWidth: '100%',
		...shadow.sm,
	},
	buttonText: { fontSize: 16, fontFamily: fontFamily.bold, flexShrink: 1 },
})
