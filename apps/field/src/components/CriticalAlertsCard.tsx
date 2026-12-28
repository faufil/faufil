import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import { useCriticalAlertAction } from '../hooks/useCriticalAlertAction'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { Text } from './Text'
import { TitledCard } from './TitledCard'

const MESSAGE_KEYS = {
	granted: 'criticalGranted',
	denied: 'criticalDenied',
	'not-determined': 'criticalNotDetermined',
	unsupported: 'criticalUnsupported',
} as const

// Shows whether urgent Messages and Alertes can ring through silent
// mode and sleep, and offers the one gesture that fixes it: the iOS Critical Alerts prompt
// (asked once, with this explanation in front of it), or Android's Do Not Disturb access
// screen (`useCriticalAlertAction`). A refusal is stated, never hidden.
export function CriticalAlertsCard() {
	const styles = useStyles()
	const { t } = useTranslation()
	const { state, action } = useCriticalAlertAction()
	// Nothing to say before the first read, or where the native module can't answer.
	if (state === null || state === 'unavailable') return null
	const message = t(`field.profile.${MESSAGE_KEYS[state]}`)

	return (
		<TitledCard title={t('field.profile.criticalTitle')}>
			<Text style={styles.hint} testID="critical-alerts-state">
				{message}
			</Text>
			{action ? (
				<TouchableOpacity
					style={styles.button}
					onPress={() => void action.run()}
					accessibilityRole="button"
					accessibilityLabel={action.label}
				>
					<Text style={styles.buttonText}>{action.label}</Text>
				</TouchableOpacity>
			) : null}
		</TitledCard>
	)
}

const useStyles = themedStyles((colors) => ({
	hint: { fontSize: fontSize.xs, color: colors.mutedForeground },
	button: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.md,
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[4],
		alignItems: 'center',
	},
	buttonText: {
		color: colors.foreground,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
	},
}))
