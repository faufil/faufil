import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, fontSize, spacing, themedStyles } from '../theme'
import { Text } from './Text'

// A file the phone could not get: « Pas de réseau » with « Réessayer », never an
// empty bubble.
export function AttachmentRetry({
	reason,
	onRetry,
	inverted = false,
}: {
	reason: 'offline' | 'gone'
	onRetry: () => void
	// On the dark photo viewer.
	inverted?: boolean
}) {
	const styles = useStyles()
	const { t } = useTranslation()
	return (
		<View style={styles.container} accessibilityLiveRegion="polite">
			<Text style={[styles.reason, inverted && styles.inverted]}>
				{t(`field.messages.attachment.${reason}`)}
			</Text>
			<TouchableOpacity style={styles.retry} onPress={onRetry} accessibilityRole="button">
				<Text style={[styles.retryText, inverted && styles.inverted]}>
					{t('field.messages.attachment.retry')}
				</Text>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { alignItems: 'center', padding: spacing[2] },
	reason: { fontSize: fontSize.xs, color: colors.mutedForeground, textAlign: 'center' },
	retry: { minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: spacing[2] },
	retryText: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.actionText,
	},
	inverted: { color: colors.onScrim },
}))
