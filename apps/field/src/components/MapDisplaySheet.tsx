import { Check, Download, WifiOff, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Image, Switch, TouchableOpacity, View } from 'react-native'

import { type BasemapAvailability, isBasemapAvailable } from '../lib/basemap-availability'
import { BASEMAP_OPTIONS, basemapLabelKey, basemapThumbnail } from '../lib/basemap-thumbnails'
import type { MapStyleId } from '../lib/map-styles'
import type { OfflineMapCardState } from '../lib/offline-map-card'
import type { OfflineZoneView } from '../lib/offline-map-zone'
import { fontFamily, themedStyles, useTheme } from '../theme'
import { BasemapOnlineTag } from './BasemapOnlineTag'
import { MapSheet } from './MapSheet'
import { SheetTitle } from './MapSheetParts'
import { OfflineMapCard } from './OfflineMapCard'
import { Text } from './Text'

export interface MapDisplaySheetProps {
	visible: boolean
	onClose: () => void
	availability: BasemapAvailability & { hasInstanceStyle?: boolean }
	onSelectStyle: (styleId: MapStyleId) => void
	showMoyenLabels: boolean
	onToggleMoyenLabels: () => void
	showPoiLabels: boolean
	onTogglePoiLabels: () => void
	// The line opens the zone; its actions are in the zone's sheet.
	offlineMap: { state: OfflineMapCardState; zone: OfflineZoneView | null; onShowZone: () => void }
}

// « Affichage de la carte » (planches 8, 9, 24). Choices stay on the device.
export function MapDisplaySheet({
	visible,
	onClose,
	availability,
	onSelectStyle,
	showMoyenLabels,
	onToggleMoyenLabels,
	showPoiLabels,
	onTogglePoiLabels,
	offlineMap,
}: MapDisplaySheetProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const { state } = offlineMap
	const packStyleId = state.kind === 'ready' ? state.styleId : null

	const header = (
		<View style={styles.header}>
			<SheetTitle>{t('field.map.settings')}</SheetTitle>
			<TouchableOpacity
				style={styles.close}
				onPress={onClose}
				accessibilityRole="button"
				accessibilityLabel={t('common.close')}
				testID="map-display-close"
			>
				<X size={22} color={colors.foreground} />
			</TouchableOpacity>
		</View>
	)

	return (
		<MapSheet visible={visible} onClose={onClose} header={header}>
			{availability.offlineStyleId && (
				<View style={styles.offlineLine} testID="map-display-offline">
					<WifiOff size={18} color={colors.warningText} />
					<Text style={styles.offlineText}>
						{t('field.map.offlineOnly', {
							name: t(basemapLabelKey(availability.offlineStyleId)),
						})}
					</Text>
				</View>
			)}
			<View style={styles.grid}>
				{BASEMAP_OPTIONS.map((option) => {
					const selected = availability.shownStyleId === option.id
					const available = isBasemapAvailable(availability, option.id)
					const label = t(option.labelKey)
					return (
						<TouchableOpacity
							key={option.id}
							style={styles.tile}
							onPress={() => onSelectStyle(option.id)}
							disabled={!available}
							accessibilityRole="button"
							accessibilityLabel={label}
							accessibilityState={{ selected, disabled: !available }}
							testID={`map-display-basemap-${option.id}`}
						>
							<View style={[styles.thumbnailFrame, selected && styles.thumbnailSelected]}>
								<Image
									source={basemapThumbnail(option.id)}
									style={[styles.thumbnail, !available && styles.unavailableImage]}
								/>
								{selected && (
									<View style={styles.check}>
										<Check size={14} color={colors.primaryForeground} strokeWidth={3} />
									</View>
								)}
								{packStyleId === option.id && (
									<View style={styles.packBadge}>
										<Download size={13} color={colors.actionText} strokeWidth={2.5} />
									</View>
								)}
							</View>
							<Text
								style={[
									styles.tileLabel,
									selected && styles.tileLabelSelected,
									!available && styles.tileLabelUnavailable,
								]}
								numberOfLines={1}
							>
								{label}
							</Text>
							<BasemapOnlineTag styleId={option.id} availability={availability} />
						</TouchableOpacity>
					)
				})}
			</View>
			<View>
				<ToggleRow
					label={t('field.map.showMoyenLabels')}
					value={showMoyenLabels}
					onToggle={onToggleMoyenLabels}
					switchTestID="map-labels-moyen"
				/>
				<ToggleRow
					label={t('field.map.showPoiLabels')}
					value={showPoiLabels}
					onToggle={onTogglePoiLabels}
					switchTestID="map-labels-poi"
				/>
			</View>
			<OfflineMapCard {...offlineMap} />
		</MapSheet>
	)
}

function ToggleRow({
	label,
	value,
	onToggle,
	switchTestID,
}: { label: string; value: boolean; onToggle: () => void; switchTestID: string }) {
	const styles = useStyles()
	const { colors } = useTheme()
	return (
		<View style={styles.toggleRow}>
			<Text style={styles.toggleLabel}>{label}</Text>
			<Switch
				value={value}
				onValueChange={onToggle}
				accessibilityLabel={label}
				trackColor={{ true: colors.primary, false: colors.inputBorder }}
				thumbColor={colors.background}
				testID={switchTestID}
			/>
		</View>
	)
}

const CHIP = 22
const CHIP_FRAME = {
	position: 'absolute',
	width: CHIP,
	height: CHIP,
	borderRadius: CHIP / 2,
	alignItems: 'center',
	justifyContent: 'center',
} as const

const useStyles = themedStyles((colors) => ({
	header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
	close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
	offlineLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	offlineText: {
		flex: 1,
		fontSize: 14,
		fontFamily: fontFamily.medium,
		color: colors.warningText,
	},
	grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginHorizontal: -5 },
	tile: { width: '25%', paddingHorizontal: 5, alignItems: 'center', gap: 6 },
	thumbnailFrame: {
		width: '100%',
		height: 60,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: 'hidden',
	},
	// Signalled by the ring, the check and the label, not by colour alone.
	thumbnailSelected: { borderWidth: 3, borderColor: colors.primary },
	thumbnail: { width: '100%', height: '100%' },
	unavailableImage: { opacity: 0.35 },
	check: { ...CHIP_FRAME, top: 4, right: 4, backgroundColor: colors.primary },
	packBadge: { ...CHIP_FRAME, bottom: 4, left: 4, backgroundColor: colors.card },
	tileLabel: {
		fontSize: 13,
		lineHeight: 16,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
		textAlign: 'center',
	},
	tileLabelSelected: {
		fontFamily: fontFamily.semibold,
		color: colors.primaryStrong,
	},
	tileLabelUnavailable: { color: colors.mutedForeground },
	toggleRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
	toggleLabel: {
		flex: 1,
		fontSize: 16,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
}))
