import { toHexPalette } from '@faufil/design-tokens'
import { GeoJSONSource, Layer, Marker } from '@maplibre/maplibre-react-native'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { StyleSheet, View } from 'react-native'

import { Text } from '../components/Text'
import { type Bounds, offlineZoneGeoJSON } from '../lib/offline-zone-geometry'
import { fontFamily } from '../theme'
import type { OfflineZoneInk } from '../theme/offline-zone-ink'

// Drawn on the basemap, so it doesn't follow the theme (see theme/map-colors.ts).
const VEIL_COLOR = toHexPalette().warm[900]

interface SourceProps {
	// `offline-zone` for « Voir la zone », `offline-edge` without network.
	prefix: string
	data: GeoJSON.FeatureCollection
}

/** Everything outside the zone, darkened. */
export function OfflineZoneVeil({ prefix, data }: SourceProps) {
	return (
		<GeoJSONSource id={`${prefix}-veil`} data={data}>
			<Layer
				id={`${prefix}-veil-fill`}
				type="fill"
				paint={{ 'fill-color': VEIL_COLOR, 'fill-opacity': 0.45 }}
			/>
		</GeoJSONSource>
	)
}

/** The green line with its white casing (maquette 2615, 01 to 05). */
export function OfflineZoneFrame({ prefix, data, ink }: SourceProps & { ink: OfflineZoneInk }) {
	return (
		<GeoJSONSource id={`${prefix}-frame`} data={data}>
			<Layer
				id={`${prefix}-frame-casing`}
				type="line"
				layout={{ 'line-join': 'round' }}
				paint={{ 'line-color': ink.casing, 'line-width': 8 }}
			/>
			<Layer
				id={`${prefix}-frame-line`}
				type="line"
				layout={{ 'line-join': 'round' }}
				paint={{ 'line-color': ink.frame, 'line-width': 4 }}
			/>
		</GeoJSONSource>
	)
}

interface Props {
	bounds: Bounds
	// Where « Fin de la carte hors ligne » sits, or null when no edge is on screen.
	labelAt: { lat: number; lon: number } | null
	ink: OfflineZoneInk
}

// Without network and with a complete Pack, its limit on the usual map (maquette
// 2615, 05). Declared where « Voir la zone » draws, between the Zones and the markers, so the
// Moyens, the POI and the person's own position stay visible outside it.
export function MapScreenOfflineEdgeLayers({ bounds, labelAt, ink }: Props) {
	const { t } = useTranslation()
	const key = JSON.stringify(bounds)
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the bounds, rebuilt each render.
	const geoJSON = useMemo(() => offlineZoneGeoJSON(bounds, [], null), [key])
	return (
		<>
			<OfflineZoneVeil prefix="offline-edge" data={geoJSON.veil} />
			<OfflineZoneFrame prefix="offline-edge" data={geoJSON.frame} ink={ink} />
			{labelAt && (
				<Marker lngLat={[labelAt.lon, labelAt.lat]} anchor="center">
					<View style={[styles.label, { backgroundColor: ink.frame }]} testID="offline-edge-label">
						<Text style={[styles.labelText, { color: ink.casing }]}>
							{t('field.map.offline.zone.edge')}
						</Text>
					</View>
				</Marker>
			)}
		</>
	)
}

const styles = StyleSheet.create({
	label: { minHeight: 30, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 15 },
	labelText: { fontSize: 14, fontFamily: fontFamily.bold },
})
