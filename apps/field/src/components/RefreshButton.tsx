import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity } from 'react-native'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	isFetching: boolean
	onPress: () => void
}

// Shared by every empty-state screen that offers a manual retry — the
// design-system primary button (`colors.primary`/`colors.primaryForeground`),
// same as every other primary CTA in the app (e.g. DisclosureScreen). The
// disabled state uses a darker step of the same scale rather than an
// arbitrary gray: white on `primaryDeep` (primary 600 in light) still clears WCAG AA
// (7.8:1) where the old flat gray (`#aaa`) fell to 2.32:1.
export function RefreshButton({ isFetching, onPress }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()

	return (
		<TouchableOpacity
			style={[styles.button, isFetching && styles.buttonDisabled]}
			disabled={isFetching}
			onPress={onPress}
		>
			{isFetching ? (
				<ActivityIndicator color={colors.primaryForeground} size="small" />
			) : (
				<Text style={styles.buttonText}>{t('field.refresh')}</Text>
			)}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[3],
		alignItems: 'center',
		marginTop: spacing[4],
		minWidth: 140,
	},
	buttonDisabled: { backgroundColor: colors.primaryDeep },
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
}))
