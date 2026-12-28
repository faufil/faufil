import { Download } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import { basemapLabelKey } from '../lib/basemap-thumbnails'
import type { OfflineMapCardState } from '../lib/offline-map-card'
import { byteSizeMessageKey, toByteSizeDisplay } from '../lib/offline-map-pack'
import { type OfflineZoneView, zoneSizeLabel } from '../lib/offline-map-zone'
import { fontFamily, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	state: OfflineMapCardState
	// The zone « Voir la zone » shows, or null: no button then.
	zone: OfflineZoneView | null
	onShowZone: () => void
}

export function useByteSize() {
	const { t } = useTranslation()
	return (bytes: number) => {
		const display = toByteSizeDisplay(bytes)
		return t(byteSizeMessageKey(display), { value: display.value })
	}
}

// « Carte hors ligne » at the bottom of « Affichage de la carte », one line per
// state (maquette 2615, 08). Its one button opens the zone; the actions are in its sheet.
export function OfflineMapCard({ state, zone, onShowZone }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const size = useByteSize()
	const km = zone ? zoneSizeLabel(zone.bounds, i18n.language) : ''

	function subtitle(): string | null {
		switch (state.kind) {
			case 'loading':
				return null
			case 'to-download':
				return t('field.map.offline.basemapSize', { name: t(basemapLabelKey(state.styleId)), km })
			case 'downloading':
				return t('field.map.offline.progress', {
					percent: state.percent,
					size: size(state.sizeBytes),
				})
			case 'ready':
				return t('field.map.offline.readySize', {
					name: t(basemapLabelKey(state.styleId)),
					km,
					size: size(state.sizeBytes),
				})
			case 'perimeter-changed':
				return t(
					state.change === 'grown'
						? 'field.map.offline.missingPart'
						: 'field.map.offline.perimeterChanged',
				)
			case 'interrupted':
				return state.percent === null
					? t('field.map.offline.interrupted')
					: t('field.map.offline.interruptedAt', { percent: state.percent })
			case 'not-packable':
				return t('field.map.offline.notPackable')
			case 'too-large':
				return t('field.map.offline.tooLargeShort')
			case 'no-perimeter':
				return t('field.map.offline.noPerimeter')
		}
	}

	const ready = state.kind === 'ready'
	return (
		<View style={styles.card} testID={`offline-map-${state.kind}`}>
			<View style={[styles.iconCircle, ready && styles.iconCircleReady]}>
				<Download size={18} color={ready ? colors.actionText : colors.foreground} />
			</View>
			<View style={styles.body}>
				<Text style={styles.title}>{t('field.map.offline.title')}</Text>
				{state.kind === 'loading' ? (
					<ActivityIndicator size="small" color={colors.mutedForeground} style={styles.spinner} />
				) : (
					<Text style={styles.subtitle}>{subtitle()}</Text>
				)}
				{state.kind === 'downloading' && <ProgressBar percent={state.percent} />}
			</View>
			{zone && (
				<TouchableOpacity
					style={styles.action}
					onPress={onShowZone}
					accessibilityRole="button"
					testID="offline-map-show-zone"
				>
					<Text style={styles.actionText}>{t('field.map.offline.showZone')}</Text>
				</TouchableOpacity>
			)}
		</View>
	)
}

export function ProgressBar({ percent }: { percent: number }) {
	const styles = useStyles()
	return (
		<View
			style={styles.track}
			accessibilityRole="progressbar"
			accessibilityValue={{ min: 0, max: 100, now: percent }}
		>
			<View style={[styles.fill, { width: `${percent}%` }]} />
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		minHeight: 64,
		paddingVertical: 8,
		paddingHorizontal: 12,
		borderRadius: 12,
		backgroundColor: colors.muted,
	},
	iconCircle: {
		width: 36,
		height: 36,
		borderRadius: 18,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: colors.card,
	},
	iconCircleReady: { backgroundColor: colors.primarySurface },
	body: { flex: 1, minWidth: 0, gap: 1 },
	title: {
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	subtitle: { fontSize: 13, color: colors.mutedText },
	spinner: { alignSelf: 'flex-start' },
	track: {
		height: 6,
		marginTop: 4,
		borderRadius: 3,
		backgroundColor: colors.progressTrack,
		overflow: 'hidden',
	},
	fill: { height: '100%', backgroundColor: colors.primary },
	action: {
		minHeight: 44,
		paddingHorizontal: 14,
		borderRadius: 10,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: colors.card,
	},
	actionText: {
		fontSize: 14,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
}))
