import { CloudOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { Text } from '../components/Text'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	operationName: string | null
	onResume: () => void
	onRetry: () => void
}

// The Operation picker's list could not load (offline or an error)
// while this phone tracks an Operation: offer to resume it by name, since it is known
// locally whatever the network does.
export function OperationPickerOfflineCard({ operationName, onResume, onRetry }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	return (
		<View style={[styles.center, { paddingTop: safeAreaTopInset + spacing[4] }]}>
			<CloudOff size={28} color={colors.mutedForeground} />
			<Text style={styles.offlineTitle}>{t('field.operationPicker.offlineTitle')}</Text>
			<Text style={styles.offlineOperationName}>
				{operationName ?? t('field.operationPicker.offlineUnnamedOperation')}
			</Text>
			<TouchableOpacity
				style={styles.offlineResumeButton}
				onPress={onResume}
				accessibilityRole="button"
			>
				<Text style={styles.offlineResumeButtonText}>
					{t('field.operationPicker.offlineResume')}
				</Text>
			</TouchableOpacity>
			<TouchableOpacity onPress={onRetry} accessibilityRole="button">
				<Text style={styles.offlineRetryLink}>{t('field.loadState.retry')}</Text>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	center: {
		flex: 1,
		justifyContent: 'center',
		alignItems: 'center',
		padding: spacing[6],
		backgroundColor: colors.background,
	},
	offlineTitle: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
		textAlign: 'center',
		marginTop: spacing[2],
	},
	offlineOperationName: {
		fontSize: fontSize.sm,
		color: colors.mutedForeground,
		textAlign: 'center',
	},
	offlineResumeButton: {
		marginTop: spacing[3],
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[5],
	},
	offlineResumeButtonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	offlineRetryLink: {
		marginTop: spacing[3],
		fontSize: fontSize.sm,
		color: colors.mutedForeground,
		textDecorationLine: 'underline',
	},
}))
