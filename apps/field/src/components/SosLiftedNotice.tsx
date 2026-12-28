import { ShieldCheck } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// Where the SOS banner stood: the coordination lifted the person's SOS. Stays until
// closed, so a glance away from the screen does not miss it.
export function SosLiftedNotice({ onDismiss }: { onDismiss: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const title = t('field.notifications.push.sosLifted.title')
	const body = t('field.notifications.push.sosLifted.body')
	useAnnounceOnAppear(`${title}. ${body}`)

	return (
		<View style={styles.container} accessibilityLiveRegion="polite" testID="sos-lifted-notice">
			<ShieldCheck size={22} color={colors.infoText} />
			<View style={styles.text}>
				<Text style={styles.title}>{title}</Text>
				<Text style={styles.body}>{body}</Text>
			</View>
			<TouchableOpacity
				onPress={onDismiss}
				accessibilityRole="button"
				testID="sos-lifted-dismiss"
				style={styles.action}
			>
				<Text style={styles.actionLabel}>{t('field.sos.dismiss')}</Text>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		backgroundColor: colors.infoSurface,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
	},
	text: { flex: 1, gap: 2 },
	title: { fontSize: fontSize.sm, fontFamily: fontFamily.bold, color: colors.infoText },
	body: { fontSize: fontSize.xs, fontFamily: fontFamily.normal, color: colors.infoText },
	action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing[2] },
	actionLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.infoText,
		textDecorationLine: 'underline',
	},
}))
