import {
	Check,
	ChevronLeft,
	Crosshair,
	Download,
	Layers,
	type LucideIcon,
	Map as MapIcon,
	Trash2,
	TriangleAlert,
	X,
} from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { basemapLabelKey } from '../lib/basemap-thumbnails'
import { formatLocaleDate } from '../lib/format-locale-date'
import type { OfflineMapCardState } from '../lib/offline-map-card'
import { type OfflineZoneView, distanceToZoneLabel, zoneSizeLabel } from '../lib/offline-map-zone'
import { isUpdatable } from '../lib/offline-pack-change'
import { fontSize, spacing, themedStyles, useTheme } from '../theme'
import { MapSheet } from './MapSheet'
import { SheetButton, SheetConfirm, SheetTitle } from './MapSheetParts'
import { ProgressBar, useByteSize } from './OfflineMapCard'
import { Text } from './Text'
import { GENEROUS_HIT_SLOP } from './hit-slop'

export interface OfflineZoneActions {
	onDownload: () => void
	onUpdate: () => void
	onRetry: () => void
	onDelete: () => Promise<void>
	onChooseBasemap: () => void
}

export interface OfflineZoneSheetProps extends OfflineZoneActions {
	visible: boolean
	state: OfflineMapCardState
	zone: OfflineZoneView
	position: { lat: number; lon: number } | null
	busy: boolean
	onBack: () => void
	onClose: () => void
	onHeight: (height: number) => void
}

type Tone = 'primary' | 'warning' | 'neutral'

interface Line {
	icon: LucideIcon
	tone: Tone
	text: string
	testID?: string
}

type Action =
	| { kind: 'download'; large: boolean }
	| { kind: 'update' }
	| { kind: 'retry' }
	| { kind: 'delete' }
	| { kind: 'choose-basemap' }

/** The one action each state offers in the sheet, if any. */
export function zoneSheetAction(state: OfflineMapCardState): Action | null {
	switch (state.kind) {
		case 'to-download':
			return { kind: 'download', large: state.large }
		case 'ready':
			return { kind: 'delete' }
		case 'perimeter-changed':
			return isUpdatable(state.change) ? { kind: 'update' } : { kind: 'delete' }
		case 'interrupted':
			return { kind: 'retry' }
		case 'too-large':
			return { kind: 'choose-basemap' }
		default:
			return null
	}
}

// What the sheet says, split around the progress bar (maquette 2615, 02 and 09).
type T = ReturnType<typeof useTranslation>['t']

const warning = (text: string): Line => ({ icon: TriangleAlert, tone: 'warning', text })

// Above the bar: whether the zone changed, its basemap and size, when it was downloaded.
function headLines(
	t: T,
	language: string,
	size: (bytes: number) => string,
	props: OfflineZoneSheetProps,
) {
	const { state, zone } = props
	const lines: Line[] = []
	if (state.kind === 'perimeter-changed') {
		const updatable = isUpdatable(state.change)
		lines.push(
			warning(
				t(updatable ? 'field.map.offline.zone.changed' : 'field.map.offline.perimeterChanged'),
			),
		)
	}
	const name = 'styleId' in state ? t(basemapLabelKey(state.styleId)) : ''
	const km = zoneSizeLabel(zone.measured, language)
	const text =
		state.kind === 'ready'
			? t('field.map.offline.readySize', { name, km, size: size(state.sizeBytes) })
			: t('field.map.offline.basemapSize', { name, km })
	lines.push({ icon: MapIcon, tone: 'neutral', text, testID: 'offline-zone-size' })
	if (state.kind === 'ready') {
		const date = formatLocaleDate(language, new Date(state.downloadedAt))
		lines.push({
			icon: Check,
			tone: 'primary',
			text: t('field.map.offline.zone.downloadedOn', { date }),
		})
	}
	return lines
}

function stateWarning(t: T, state: OfflineMapCardState): Line | null {
	if (state.kind === 'too-large') return warning(t('field.map.offline.tooLarge'))
	if (state.kind === 'perimeter-changed' && state.change === 'too-large') {
		return warning(t('field.map.offline.tooLarge'))
	}
	if (state.kind === 'to-download' && state.large)
		return warning(t('field.map.offline.largeWarning'))
	if (state.kind === 'interrupted') return warning(t('field.map.offline.interrupted'))
	return null
}

// Under the bar: what stops the download, then where the person stands.
function tailLines(t: T, language: string, props: OfflineZoneSheetProps) {
	const { state, zone, position } = props
	const lines: Line[] = []
	const stop = stateWarning(t, state)
	if (stop) lines.push(stop)
	if (!zone.showDistance || !position) return lines
	const distance = distanceToZoneLabel(position, zone.bounds, language)
	lines.push({
		icon: Crosshair,
		tone: distance ? 'warning' : 'primary',
		text: distance
			? t('field.map.offline.zone.distance', { distance })
			: t('field.map.offline.zone.inside'),
		testID: 'offline-zone-distance',
	})
	return lines
}

function useZoneLines(props: OfflineZoneSheetProps) {
	const { t, i18n } = useTranslation()
	const size = useByteSize()
	return {
		head: headLines(t, i18n.language, size, props),
		tail: tailLines(t, i18n.language, props),
	}
}

// The « Carte hors ligne » sheet over the zone (maquette 2615, 01 to 04 and 09): what
// the zone is, where the person stands, and the one action of its state.
export function OfflineZoneSheet(props: OfflineZoneSheetProps) {
	const { visible, state, busy, onBack, onClose, onHeight } = props
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const size = useByteSize()
	const [confirmingDelete, setConfirmingDelete] = useState(false)
	useEffect(() => {
		if (!visible) setConfirmingDelete(false)
	}, [visible])
	const { head, tail } = useZoneLines(props)

	if (confirmingDelete) {
		return (
			<MapSheet visible={visible} onClose={() => setConfirmingDelete(false)} onHeight={onHeight}>
				<SheetConfirm
					title={t('field.map.offline.deleteConfirm')}
					confirmLabel={t('field.map.offline.deleteAction')}
					confirmVariant="danger"
					confirmIcon={Trash2}
					cancelLabel={t('field.map.offline.keep')}
					submitting={busy}
					onConfirm={() => props.onDelete().then(() => setConfirmingDelete(false))}
					onCancel={() => setConfirmingDelete(false)}
				/>
			</MapSheet>
		)
	}

	const header = (
		<View style={styles.header}>
			<TouchableOpacity
				style={styles.headerButton}
				onPress={onBack}
				accessibilityRole="button"
				accessibilityLabel={t('field.map.settings')}
				hitSlop={GENEROUS_HIT_SLOP}
				testID="offline-zone-back"
			>
				<ChevronLeft size={24} color={colors.foreground} />
			</TouchableOpacity>
			<View style={styles.headerTitle}>
				<SheetTitle>{t('field.map.offline.title')}</SheetTitle>
			</View>
			<TouchableOpacity
				style={styles.headerButton}
				onPress={onClose}
				accessibilityRole="button"
				accessibilityLabel={t('common.close')}
				hitSlop={GENEROUS_HIT_SLOP}
				testID="offline-zone-close"
			>
				<X size={22} color={colors.foreground} />
			</TouchableOpacity>
		</View>
	)
	const progress =
		state.kind === 'downloading' || state.kind === 'interrupted' ? state.percent : null
	const tone = { primary: colors.primary, warning: colors.warningText, neutral: colors.foreground }

	return (
		<MapSheet visible={visible} onClose={onClose} header={header} onHeight={onHeight}>
			<View style={styles.lines} testID={`offline-zone-${state.kind}`}>
				{head.map((line) => (
					<ZoneLine key={line.text} line={line} color={tone[line.tone]} />
				))}
				{progress !== null && <ProgressBar percent={progress} />}
				{state.kind === 'downloading' && (
					<Text style={styles.progressText} accessibilityLiveRegion="polite">
						{t('field.map.offline.progress', {
							percent: state.percent,
							size: size(state.sizeBytes),
						})}
					</Text>
				)}
				{tail.map((line) => (
					<ZoneLine key={line.text} line={line} color={tone[line.tone]} />
				))}
			</View>
			<ZoneAction {...props} onRequestDelete={() => setConfirmingDelete(true)} />
		</MapSheet>
	)
}

function ZoneLine({ line, color }: { line: Line; color: string }) {
	const styles = useStyles()
	const Icon = line.icon
	return (
		<View style={styles.line} testID={line.testID}>
			<Icon size={20} color={color} />
			<Text style={styles.lineText}>{line.text}</Text>
		</View>
	)
}

function ZoneAction(props: OfflineZoneSheetProps & { onRequestDelete: () => void }) {
	const { t } = useTranslation()
	const action = zoneSheetAction(props.state)
	if (!action) return null
	const { busy } = props
	switch (action.kind) {
		case 'download':
			return (
				<SheetButton
					label={t(
						action.large ? 'field.map.offline.confirmLargeDownload' : 'field.map.offline.download',
					)}
					variant="primary"
					icon={Download}
					submitting={busy}
					onPress={props.onDownload}
					testID="offline-map-download"
				/>
			)
		case 'update':
			return (
				<SheetButton
					label={t('field.map.offline.update')}
					variant="primary"
					icon={Download}
					submitting={busy}
					onPress={props.onUpdate}
					testID="offline-map-update"
				/>
			)
		case 'retry':
			return (
				<SheetButton
					label={t('common.retry')}
					variant="primary"
					icon={Download}
					submitting={busy}
					onPress={props.onRetry}
					testID="offline-map-retry"
				/>
			)
		case 'delete':
			return (
				<SheetButton
					label={t('field.map.offline.deleteAction')}
					variant="secondary"
					icon={Trash2}
					disabled={busy}
					onPress={props.onRequestDelete}
					testID="offline-map-delete"
				/>
			)
		case 'choose-basemap':
			return (
				<SheetButton
					label={t('field.map.offline.zone.chooseBasemap')}
					variant="secondary"
					icon={Layers}
					onPress={props.onChooseBasemap}
					testID="offline-map-choose-basemap"
				/>
			)
	}
}

const useStyles = themedStyles((colors) => ({
	header: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
	headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
	headerTitle: { flex: 1 },
	lines: { gap: spacing[3] },
	line: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
	lineText: { flex: 1, fontSize: fontSize.base, color: colors.foreground },
	progressText: { fontSize: fontSize.base, color: colors.mutedText },
}))
