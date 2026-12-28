import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text } from './Text'

// Amendement — "Sortir de l'opération" gains the confirmation
// sheet the amendment asks for, naming its consequence in full before the
// gesture. Unlike SignOutConfirmSheet/WipeLocalDataSheet this carries no
// pending/error state: `leaveOperation` (lib/leave-operation.ts) is
// deliberately best-effort and never rejects — by the time this sheet's
// confirm button's promise settles, MainTabs has already stopped tracking and
// navigated back to the Operation picker ("l'arrêt local
// ne dépend d'aucun appel serveur"), unmounting this sheet along with it.

interface Props {
	visible: boolean
	onClose: () => void
	onConfirm: () => Promise<void>
}

export function LeaveOperationConfirmSheet({ visible, onClose, onConfirm }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()

	return (
		<BottomSheet visible={visible} onClose={onClose}>
			<Text style={styles.title}>{t('field.profile.leaveOperationConfirmTitle')}</Text>
			<Text style={styles.message}>{t('field.profile.leaveOperationConfirmMessage')}</Text>

			<TouchableOpacity
				style={styles.confirmButton}
				onPress={() => void onConfirm()}
				accessibilityRole="button"
				accessibilityLabel={t('field.profile.leaveOperation')}
			>
				<Text style={styles.confirmButtonText}>{t('field.profile.leaveOperation')}</Text>
			</TouchableOpacity>

			<TouchableOpacity onPress={onClose} accessibilityRole="button">
				<Text style={styles.cancel}>{t('common.cancel')}</Text>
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
	message: { fontSize: fontSize.sm, color: colors.foreground, marginTop: spacing[2] },
	// "bouton de confirmation neutre foncé": neither the outline doors
	// above it nor the red danger styling below fits a reversible-by-rejoining
	// action, so this gets its own dark-neutral treatment.
	confirmButton: {
		backgroundColor: colors.foreground,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
		marginTop: spacing[4],
	},
	confirmButtonText: {
		color: colors.card,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	cancel: {
		color: colors.mutedForeground,
		textAlign: 'center',
		fontSize: fontSize.sm,
		marginTop: spacing[3],
	},
}))
