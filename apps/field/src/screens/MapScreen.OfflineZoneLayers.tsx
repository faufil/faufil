import { toHexPalette } from '@faufil/design-tokens'
import { GeoJSONSource, Images, Layer, Marker } from '@maplibre/maplibre-react-native'
import { Check, Download, TriangleAlert } from 'lucide-react-native'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { StyleSheet, View } from 'react-native'

import { Text } from '../components/Text'
import type { OfflineZoneTag, OfflineZoneView } from '../lib/offline-map-zone'
import { boundsUnion, offlineZoneGeoJSON } from '../lib/offline-zone-geometry'
import { fontFamily } from '../theme'
import type { OfflineZoneInk } from '../theme/offline-zone-ink'
import { themeColors } from '../theme/tokens'
import { OfflineZoneFrame, OfflineZoneVeil } from './MapScreen.OfflineEdgeLayers'

// Drawn on the basemap, so they don't follow the theme (see theme/map-colors.ts): the frame
// follows the basemap shown, the rest reads on any basemap.
const steps = toHexPalette()
const colors = {
	missing: steps.amber[900],
	white: themeColors.light.card,
}
const HATCH_IMAGE = 'offline-zone-hatch'
const HATCH_IMAGES = { [HATCH_IMAGE]: require('../assets/map-icons/offline-zone-hatch.png') }
// The tags sit just above the frame's top edge (maquette 2615, 01 to 04).
const TAG_OFFSET: [number, number] = [-4, -8]

function TagLabel({ tag, ink }: { tag: OfflineZoneTag; ink: OfflineZoneInk }) {
	const { t } = useTranslation()
	const Icon = tag.kind === 'downloaded' ? Check : Download
	let label = t('field.map.offline.zone.toDownload')
	if (tag.kind === 'percent') label = t('field.map.offline.zone.percent', { percent: tag.percent })
	if (tag.kind === 'downloaded') label = t('field.map.offline.zone.downloaded')
	return (
		<View style={[styles.tag, { backgroundColor: ink.frame }]} testID="offline-zone-tag">
			<Icon size={16} color={ink.casing} strokeWidth={2.5} />
			<Text style={[styles.tagText, { color: ink.casing }]}>{label}</Text>
		</View>
	)
}

// The zone of the offline map: the frame, the veil outside it, and the hatched part
// of the Périmètre the Pack misses. Declared between the Zones and the markers, so the veil
// passes under the Moyens, the POI and the person's own position. The GeoJSON is memoized on
// the view: a fresh collection per render re-uploads to MapLibre (see MapScreen.ZoneLayers).
export function MapScreenOfflineZoneLayers({
	view,
	ink,
}: { view: OfflineZoneView; ink: OfflineZoneInk }) {
	const { t } = useTranslation()
	const { bounds, missing, perimeter } = view
	// Keyed on the coordinates: the view itself is rebuilt on every render.
	const key = JSON.stringify([bounds, missing, perimeter])
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the three.
	const geoJSON = useMemo(() => offlineZoneGeoJSON(bounds, missing, perimeter), [key])
	const missingTop = missing.length > 0 ? boundsUnion(missing[0], ...missing.slice(1)) : null
	return (
		<>
			<Images images={HATCH_IMAGES} />
			<OfflineZoneVeil prefix="offline-zone" data={geoJSON.veil} />
			<GeoJSONSource id="offline-zone-missing" data={geoJSON.missing}>
				<Layer id="offline-zone-missing-fill" type="fill" paint={{ 'fill-pattern': HATCH_IMAGE }} />
			</GeoJSONSource>
			<GeoJSONSource id="offline-zone-perimeter" data={geoJSON.perimeterOutline}>
				<Layer
					id="offline-zone-perimeter-casing"
					type="line"
					layout={{ 'line-join': 'round' }}
					paint={{ 'line-color': colors.white, 'line-width': 8 }}
				/>
				<Layer
					id="offline-zone-perimeter-line"
					type="line"
					paint={{
						'line-color': colors.missing,
						'line-width': 4,
						'line-dasharray': [2.25, 1.5],
					}}
				/>
			</GeoJSONSource>
			<OfflineZoneFrame prefix="offline-zone" data={geoJSON.frame} ink={ink} />
			<Marker lngLat={[bounds.west, bounds.north]} anchor="bottom-left" offset={TAG_OFFSET}>
				<TagLabel tag={view.tag} ink={ink} />
			</Marker>
			{missingTop && (
				<Marker
					lngLat={[missingTop.east, missingTop.north]}
					anchor="bottom-right"
					offset={[-TAG_OFFSET[0], TAG_OFFSET[1]]}
				>
					<View
						style={[styles.tag, { backgroundColor: colors.missing }]}
						testID="offline-zone-missing-tag"
					>
						<TriangleAlert size={16} color={colors.white} strokeWidth={2.5} />
						<Text style={[styles.tagText, { color: colors.white }]}>
							{t('field.map.offline.zone.missing')}
						</Text>
					</View>
				</Marker>
			)}
		</>
	)
}

const styles = StyleSheet.create({
	tag: {
		minHeight: 30,
		paddingVertical: 4,
		paddingLeft: 10,
		paddingRight: 12,
		borderRadius: 15,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
	},
	tagText: { fontSize: 14, fontFamily: fontFamily.bold },
})
