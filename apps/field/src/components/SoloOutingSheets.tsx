import { Footprints } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, TouchableOpacity, View } from 'react-native'

import { useNow } from '../hooks/useNow'
import type { AnnounceFailure, SoloStartInput } from '../hooks/useSoloOuting'
import { formatClockTime } from '../lib/format-clock-time'
import { checkReminderPermissions } from '../lib/notifications/reminder-health'
import { type SoloStartFailure, soloStartFailureKey } from '../lib/solo-start'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { ExactAlarmBanner } from './ExactAlarmBanner'
import { SoloAbsenceNotes } from './SoloAbsenceNotes'
import { SoloChipRow } from './SoloChipRow'
import { Text } from './Text'

// The Operation's own default is always offered, whatever it is.
const DURATIONS = [60, 120, 240, 480]
const INTERVALS = [15, 30, 60, 120]
const GRACES = [2, 5, 10, 15]
const ABSENCES = [30, 60, 120, 240]

function withDefault(options: readonly number[], value: number): number[] {
	return options.includes(value) ? [...options] : [...options, value].sort((a, b) => a - b)
}

interface StartProps {
	visible: boolean
	onClose: () => void
	defaults: { checkInIntervalMinutes: number; graceMinutes: number }
	failure: SoloStartFailure | null
	onStart: (input: SoloStartInput) => Promise<boolean>
}

// « Partir en solo » : durée prévue, rythme de Check-in et délai de grâce, pré-remplis depuis
// l'Opération et modifiables.
export function SoloOutingStartSheet({ visible, onClose, defaults, failure, onStart }: StartProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const [duration, setDuration] = useState(120)
	const [rhythm, setRhythm] = useState(defaults.checkInIntervalMinutes)
	const [grace, setGrace] = useState(defaults.graceMinutes)
	const [busy, setBusy] = useState(false)
	const now = useNow()
	const exactAlarmMissing = useExactAlarmMissing(visible)

	// The sheet is mounted while closed, possibly before the Operation has answered.
	useEffect(() => {
		if (!visible) return
		setRhythm(defaults.checkInIntervalMinutes)
		setGrace(defaults.graceMinutes)
	}, [visible, defaults.checkInIntervalMinutes, defaults.graceMinutes])

	return (
		<BottomSheet visible={visible} onClose={onClose}>
			<View style={styles.header}>
				<View style={styles.headerIcon}>
					<Footprints size={20} color={colors.primary} />
				</View>
				<Text style={styles.title}>{t('field.soloOuting.startTitle')}</Text>
			</View>
			<SoloChipRow
				label={t('field.soloOuting.plannedDuration')}
				options={DURATIONS}
				value={duration}
				onChange={setDuration}
				testID="solo-duration"
			/>
			<SoloChipRow
				label={t('field.soloOuting.checkInInterval')}
				options={withDefault(INTERVALS, defaults.checkInIntervalMinutes)}
				value={rhythm}
				onChange={setRhythm}
				testID="solo-interval"
			/>
			<SoloChipRow
				label={t('field.soloOuting.grace')}
				options={withDefault(GRACES, defaults.graceMinutes)}
				value={grace}
				onChange={setGrace}
				testID="solo-grace"
			/>
			{failure && <Text style={styles.error}>{t(soloStartFailureKey(failure))}</Text>}
			{exactAlarmMissing && <ExactAlarmBanner boxed />}
			<TouchableOpacity
				style={styles.confirmButton}
				disabled={busy}
				onPress={() => {
					setBusy(true)
					void onStart({
						plannedDurationMinutes: duration,
						checkInIntervalMinutes: rhythm,
						graceMinutes: grace,
					})
						.then((started) => {
							if (started) onClose()
						})
						.finally(() => setBusy(false))
				}}
				accessibilityRole="button"
				testID="solo-start-confirm"
			>
				<Footprints size={18} color={colors.primaryForeground} />
				<Text style={styles.confirmButtonText}>
					{t('field.soloOuting.startConfirm', {
						time: formatClockTime(new Date(now + duration * 60_000), i18n.language),
					})}
				</Text>
			</TouchableOpacity>
			<TouchableOpacity onPress={onClose} accessibilityRole="button">
				<Text style={styles.cancel}>{t('field.soloOuting.cancel')}</Text>
			</TouchableOpacity>
		</BottomSheet>
	)
}

// Read while the start sheet is open: the permission is granted on a system screen, so read
// again on the way back. Always false on iOS.
function useExactAlarmMissing(visible: boolean): boolean {
	const [missing, setMissing] = useState(false)
	useEffect(() => {
		if (!visible) return
		const read = () =>
			void checkReminderPermissions(true).then((next) => setMissing(next.exactAlarmMissing))
		read()
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'active') read()
		})
		return () => subscription.remove()
	}, [visible])
	return missing
}

interface NoNetworkProps {
	visible: boolean
	onClose: () => void
	failed: AnnounceFailure | null
	plannedEndAt: Date | null
	onAnnounce: (durationMinutes: number) => Promise<boolean>
}

// « Partir sans réseau » : à annoncer avant de partir, les rappels sont décalés d'autant.
export function SoloNoNetworkSheet(props: NoNetworkProps) {
	const { visible, onClose, failed, plannedEndAt, onAnnounce } = props
	const styles = useStyles()
	const { t } = useTranslation()
	const [duration, setDuration] = useState(60)
	return (
		<BottomSheet visible={visible} onClose={onClose}>
			<Text style={styles.title}>{t('field.soloOuting.noNetworkTitle')}</Text>
			<SoloChipRow
				label={t('field.soloOuting.plannedDuration')}
				options={ABSENCES}
				value={duration}
				onChange={setDuration}
				testID="solo-absence"
			/>
			<SoloAbsenceNotes durationMinutes={duration} plannedEndAt={plannedEndAt} failed={failed} />
			<TouchableOpacity
				style={styles.confirmButton}
				onPress={() =>
					void onAnnounce(duration).then((done) => {
						if (done) onClose()
					})
				}
				accessibilityRole="button"
				testID="solo-absence-confirm"
			>
				<Text style={styles.confirmButtonText}>{t('field.soloOuting.noNetworkConfirm')}</Text>
			</TouchableOpacity>
			<TouchableOpacity onPress={onClose} accessibilityRole="button">
				<Text style={styles.cancel}>{t('field.soloOuting.cancel')}</Text>
			</TouchableOpacity>
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	header: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
	headerIcon: {
		width: 40,
		height: 40,
		borderRadius: 20,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: colors.primarySurface,
	},
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	error: { fontSize: fontSize.sm, color: colors.destructive, marginTop: spacing[3] },
	confirmButton: {
		flexDirection: 'row',
		justifyContent: 'center',
		alignItems: 'center',
		gap: spacing[2],
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		marginTop: spacing[4],
	},
	confirmButtonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	cancel: {
		minHeight: 44,
		lineHeight: 44,
		color: colors.mutedForeground,
		textAlign: 'center',
		fontSize: fontSize.sm,
		marginTop: spacing[1],
	},
}))
