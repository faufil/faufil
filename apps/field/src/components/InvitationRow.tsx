import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles, useTheme } from '../theme'
import { Pill } from './Pill'
import { Text } from './Text'

// One row, shared by both invitation kinds PendingInvitationsSection
// renders: one layout and accept/decline affordance, differing only in which
// kind/role/mutation feeds it. A distinct kind color, on top of the label text, is what
// makes the two natures distinguishable "d'un coup d'œil" rather than only on close
// reading — the same bar the section-header colors already set for this screen.
//
// `isAccepting`/`isDeclining` are scoped by the caller to *this* row's own id
// (`accept.variables?.id === invitation.id`), not the mutation's bare `isPending`: a
// single shared `isPending` used to disable every row in the list at once the moment
// any one of them was acted on. The two buttons of one row still disable together
// while either is running, closing the accept/decline race on the same invitation.
//
// Extracted into its own file (out of PendingInvitationsSection.tsx) to keep both
// under the repo's file-size ratchet — no behavior change.
export function InvitationRow({
	kindLabel,
	kindBackgroundColor,
	kindTextColor,
	title,
	roleLabel,
	onAccept,
	onDecline,
	isAccepting,
	isDeclining,
}: {
	kindLabel: string
	kindBackgroundColor: string
	kindTextColor: string
	title: string
	roleLabel: string
	onAccept: () => void
	onDecline: () => void
	isAccepting: boolean
	isDeclining: boolean
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const submitting = isAccepting || isDeclining
	return (
		<View style={styles.invitationRow}>
			<View style={styles.textColumn}>
				<Pill label={kindLabel} backgroundColor={kindBackgroundColor} textColor={kindTextColor} />
				<Text style={styles.rowTitle} numberOfLines={1}>
					{title}
				</Text>
				<Pill
					label={roleLabel}
					backgroundColor={colors.primarySurface}
					textColor={colors.primaryStrong}
				/>
			</View>
			<View style={styles.invitationActions}>
				<TouchableOpacity
					style={[styles.invitationButton, styles.invitationAcceptButton]}
					disabled={submitting}
					onPress={onAccept}
					accessibilityRole="button"
					accessibilityLabel={t('invitations.acceptA11y', { name: title })}
					accessibilityState={{ disabled: submitting }}
				>
					{isAccepting ? (
						<ActivityIndicator color={colors.primaryForeground} size="small" />
					) : (
						<Text style={styles.invitationAcceptButtonText}>{t('invitations.accept')}</Text>
					)}
				</TouchableOpacity>
				<TouchableOpacity
					style={[styles.invitationButton, styles.invitationDeclineButton]}
					disabled={submitting}
					onPress={onDecline}
					accessibilityRole="button"
					accessibilityLabel={t('invitations.declineA11y', { name: title })}
					accessibilityState={{ disabled: submitting }}
				>
					{isDeclining ? (
						<ActivityIndicator color={colors.foreground} size="small" />
					) : (
						<Text style={styles.invitationDeclineButtonText}>{t('invitations.decline')}</Text>
					)}
				</TouchableOpacity>
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	invitationRow: {
		backgroundColor: colors.card,
		borderRadius: radius.lg,
		borderWidth: 1,
		borderColor: colors.border,
		...shadow.sm,
		marginBottom: spacing[2],
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[3],
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
	},
	invitationActions: { flexDirection: 'row', gap: spacing[2] },
	invitationButton: {
		borderRadius: radius.md,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[3],
	},
	invitationAcceptButton: { backgroundColor: colors.primary },
	invitationAcceptButtonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
	},
	invitationDeclineButton: {
		backgroundColor: colors.background,
		borderWidth: 1,
		borderColor: colors.border,
	},
	invitationDeclineButtonText: {
		color: colors.foreground,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
	},
	// Duplicated from OperationPickerScreen's own styles (rather than imported) so
	// this file has no reverse dependency on the screen that renders it.
	textColumn: { flex: 1, minWidth: 0 },
	rowTitle: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
}))
