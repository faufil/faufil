import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { SheetTitleBar } from './SheetTitleBar'
import { Text } from './Text'

// The Moyen sheet's confirmation step (maquettes 05, 13), split out
// to keep both files under the size ratchet. Same cancel/confirm pair as
// DeletePoiConfirmSheet. A Moyen the server no longer accepts swaps the pair for
// « Choisir un autre moyen », back to the list read again.
export function ChangeAssetConfirmView(props: {
	title: string
	detail: ReactNode
	confirmLabel: string
	feedback: string | null
	unavailable: boolean
	isPending: boolean
	onConfirm: () => void
	onCancel: () => void
	onChooseAnother: () => void
	onClose: () => void
}) {
	const { isPending } = props
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			<SheetTitleBar title={props.title} onClose={props.onClose} />
			{props.detail}
			{props.feedback && <Text style={styles.feedback}>{props.feedback}</Text>}
			{props.unavailable ? (
				<TouchableOpacity
					style={[styles.confirmButton, styles.alone]}
					onPress={props.onChooseAnother}
					accessibilityRole="button"
				>
					<Text style={styles.confirmButtonText}>{t('field.chooseAsset.chooseAnother')}</Text>
				</TouchableOpacity>
			) : (
				<View style={styles.actions}>
					<TouchableOpacity
						style={[styles.cancelButton, styles.button]}
						onPress={props.onCancel}
						disabled={isPending}
						accessibilityRole="button"
					>
						<Text style={styles.cancelButtonText}>{t('field.changeAsset.cancel')}</Text>
					</TouchableOpacity>
					<TouchableOpacity
						style={[styles.confirmButton, styles.button, isPending && styles.disabled]}
						onPress={props.onConfirm}
						disabled={isPending}
						accessibilityRole="button"
					>
						{isPending ? (
							<ActivityIndicator color={colors.primaryForeground} size="small" />
						) : (
							<Text style={styles.confirmButtonText}>{props.confirmLabel}</Text>
						)}
					</TouchableOpacity>
				</View>
			)}
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	feedback: { fontSize: fontSize.sm, color: colors.dangerText, marginBottom: spacing[2] },
	actions: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
	button: { flex: 1 },
	cancelButton: {
		alignItems: 'center',
		paddingVertical: spacing[3],
		borderRadius: radius.md,
		backgroundColor: colors.muted,
	},
	cancelButtonText: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	confirmButton: {
		alignItems: 'center',
		paddingVertical: spacing[3],
		borderRadius: radius.md,
		backgroundColor: colors.primary,
	},
	alone: { marginTop: spacing[2] },
	disabled: { opacity: 0.6 },
	confirmButtonText: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.primaryForeground,
	},
}))
