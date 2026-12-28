import { AlarmClockOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { openExactAlarmSettings } from '../lib/notifications/reminder-health'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// An amber strip for what keeps a reminder from ringing: over the Sortie's card, and
// in the start sheet for the « Alarmes et rappels » permission.
export function ReminderWarning({
	message,
	actionLabel,
	onPress,
	testID,
	boxed,
}: {
	message: string
	actionLabel?: string
	onPress?: () => void
	testID: string
	// A rounded card inside a sheet, rather than a strip across the screen.
	boxed?: boolean
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	return (
		<View style={[styles.container, boxed && styles.boxed]} testID={testID}>
			<AlarmClockOff size={20} color={colors.warningText} />
			<Text style={styles.message}>{message}</Text>
			{actionLabel !== undefined && (
				<TouchableOpacity onPress={onPress} accessibilityRole="button" style={styles.action}>
					<Text style={styles.actionLabel}>{actionLabel}</Text>
				</TouchableOpacity>
			)}
		</View>
	)
}

export function ExactAlarmBanner({ boxed }: { boxed?: boolean }) {
	const { t } = useTranslation()
	return (
		<ReminderWarning
			boxed={boxed}
			testID="solo-exact-alarm"
			message={t('field.soloOuting.exactAlarmMissing')}
			actionLabel={t('field.soloOuting.allowExactAlarm')}
			onPress={() => void openExactAlarmSettings()}
		/>
	)
}

const text = {
	fontSize: fontSize.sm,
	fontFamily: fontFamily.semibold,
} as const

const useStyles = themedStyles((colors) => ({
	container: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		minHeight: 52,
		backgroundColor: colors.warningSurface,
		borderTopWidth: 1,
		borderTopColor: colors.warningDivider,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
	},
	boxed: { borderWidth: 1, borderColor: colors.warningDivider, borderRadius: radius.md },
	message: { ...text, color: colors.warningText, flex: 1 },
	actionLabel: { ...text, color: colors.warningText },
	action: {
		minHeight: 44,
		justifyContent: 'center',
		paddingHorizontal: spacing[3],
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.warningStrong,
		backgroundColor: colors.card,
	},
}))
