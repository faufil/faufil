import { Clock } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { formatClockTime } from '../lib/format-clock-time'
import { EXTEND_DURATIONS } from '../lib/solo-extend'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { SoloChipRow } from './SoloChipRow'
import { Text } from './Text'

interface Props {
	visible: boolean
	onClose: () => void
	solo: Pick<SoloOutingApi, 'outing' | 'extensionPendingUntil' | 'extend'>
}

// « Prolonger » : la durée ajoutée et la nouvelle heure de fin.
export function SoloExtendSheet({ visible, onClose, solo }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const [duration, setDuration] = useState<number>(60)
	// From the server's end, or from the one a waiting extension gives.
	const fromEndAt = solo.extensionPendingUntil ?? solo.outing?.plannedEndAt ?? null
	const newEnd = fromEndAt ? new Date(fromEndAt.getTime() + duration * 60_000) : null
	return (
		<BottomSheet visible={visible} onClose={onClose}>
			<Text style={styles.title}>{t('field.soloOuting.extendTitle')}</Text>
			<SoloChipRow
				label={t('field.soloOuting.extendBy')}
				options={EXTEND_DURATIONS}
				value={duration}
				onChange={setDuration}
				testID="solo-extend-duration"
			/>
			<TouchableOpacity
				style={styles.confirmButton}
				disabled={newEnd === null}
				onPress={() => {
					void solo.extend(duration)
					onClose()
				}}
				accessibilityRole="button"
				testID="solo-extend-confirm"
			>
				<Clock size={18} color={colors.primaryForeground} />
				<Text style={styles.confirmButtonText}>
					{t('field.soloOuting.extendConfirm', {
						time: newEnd ? formatClockTime(newEnd, i18n.language) : '',
					})}
				</Text>
			</TouchableOpacity>
			<TouchableOpacity onPress={onClose} accessibilityRole="button">
				<Text style={styles.cancel}>{t('field.soloOuting.cancel')}</Text>
			</TouchableOpacity>
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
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
