import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import { useLiaisonState } from '../hooks/useLiaison'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text, TextInput } from './Text'

// self-service account deletion from the Field app. The rules all live
// server-side (`account.deleteMyAccount`): this screen's whole job is to make the
// consequences legible *before* the gesture, since there is nothing to undo afterwards.
//
// Friction in v1 is a plain confirmation, deliberately not a re-authentication.
// What arms the destructive button
// is typing the confirmation word, so the action can't be reached by a stray tap on a
// screen the user is scrolling.

interface Props {
	visible: boolean
	onClose: () => void
	// Called once the account is gone — the caller signs out, which drops the app back
	// to the login screen. Not done here: this component owns the confirmation, not the
	// session.
	onDeleted: () => void
}

export function DeleteAccountSheet({ visible, onClose, onDeleted }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [confirmation, setConfirmation] = useState('')
	const [error, setError] = useState<string | null>(null)
	// Refused because the caller is the last Admin somewhere. Not
	// a failure to report so much as a list to act on, so the Organizations are named.
	const [blockingOrganizations, setBlockingOrganizations] = useState<string[] | null>(null)
	// ProfileScreen only ever mounts this sheet inside an Operation, same call as
	// ChangeAssetSheet's own `useLiaisonState(true)`.
	const liaison = useLiaisonState(true)
	const offline = liaison.status === 'lost'

	const expectedWord = t('field.deleteAccount.confirmWord')
	const armed = confirmation.trim().toUpperCase() === expectedWord.toUpperCase()

	const deleteAccount = useMutation(
		trpc.account.deleteMyAccount.mutationOptions({
			onSuccess: () => {
				onDeleted()
			},
			onError: (mutationError) => {
				// The server ships the blocking Organization names in the error's data
				// (see the server's tRPC error formatter) precisely so this screen
				// can say *which* rather than "it didn't work".
				const organizations = (
					mutationError.data as { lastAdminOrganizations?: { name: string }[] } | undefined
				)?.lastAdminOrganizations
				if (organizations && organizations.length > 0) {
					setBlockingOrganizations(organizations.map((organization) => organization.name))
					return
				}
				setError(t('field.deleteAccount.error'))
			},
		}),
	)

	function handleClose() {
		setConfirmation('')
		setError(null)
		setBlockingOrganizations(null)
		onClose()
	}

	return (
		<BottomSheet visible={visible} onClose={handleClose}>
			<Text style={styles.title}>{t('field.deleteAccount.title')}</Text>

			{/* Every consequence spelled out, because none of them is reversible and two
			    of them (anonymization mid-Operation, and the deletion reaching every
			    Organization) are not what a reader would assume. */}
			<View style={styles.consequences}>
				<Consequence text={t('field.deleteAccount.consequenceImmediate')} />
				<Consequence text={t('field.deleteAccount.consequenceAnonymized')} />
				<Consequence text={t('field.deleteAccount.consequenceAssignments')} />
				<Consequence text={t('field.deleteAccount.consequenceAllOrganizations')} />
			</View>

			{blockingOrganizations ? (
				<Text style={styles.error} testID="delete-account-last-admin">
					{t('field.deleteAccount.lastAdmin', { organizations: blockingOrganizations.join(', ') })}
				</Text>
			) : (
				<>
					<Text style={styles.confirmHint}>
						{t('field.deleteAccount.confirmHint', { word: expectedWord })}
					</Text>
					<TextInput
						style={styles.input}
						value={confirmation}
						onChangeText={setConfirmation}
						autoCapitalize="characters"
						autoCorrect={false}
						accessibilityLabel={t('field.deleteAccount.confirmHint', { word: expectedWord })}
						placeholder={expectedWord}
						placeholderTextColor={colors.mutedForeground}
					/>
					{error ? <Text style={styles.error}>{error}</Text> : null}
					<TouchableOpacity
						style={[styles.dangerButton, !armed && styles.dangerButtonDisabled]}
						disabled={!armed || deleteAccount.isPending}
						// Guarded here as well as by `disabled`: the button is the one control
						// in this app that destroys an account, and a prop is a thin place to
						// hang that on.
						onPress={() => {
							if (!armed || deleteAccount.isPending) return
							// Said before firing, not discovered after: react-query's default
							// `networkMode: 'online'` pauses a mutation fired with no transport instead
							// of failing it, so this button used to spin forever while the Liaison was
							// down.
							if (offline) {
								setError(t('field.deleteAccount.offlineCannotDelete'))
								return
							}
							setError(null)
							setBlockingOrganizations(null)
							deleteAccount.mutate()
						}}
						accessibilityRole="button"
						accessibilityLabel={t('field.deleteAccount.submit')}
						accessibilityState={{ disabled: !armed || deleteAccount.isPending }}
					>
						{deleteAccount.isPending ? (
							<ActivityIndicator color={colors.dangerText} />
						) : (
							<Text style={styles.dangerButtonText}>{t('field.deleteAccount.submit')}</Text>
						)}
					</TouchableOpacity>
				</>
			)}

			<TouchableOpacity onPress={handleClose} accessibilityRole="button">
				<Text style={styles.cancel}>{t('common.cancel')}</Text>
			</TouchableOpacity>
		</BottomSheet>
	)
}

function Consequence({ text }: { text: string }) {
	const styles = useStyles()
	return (
		<View style={styles.consequenceRow}>
			<Text style={styles.bullet}>•</Text>
			<Text style={styles.consequenceText}>{text}</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	consequences: { gap: spacing[2] },
	consequenceRow: { flexDirection: 'row', gap: spacing[2] },
	bullet: { color: colors.mutedForeground, fontSize: fontSize.sm },
	consequenceText: { flex: 1, color: colors.foreground, fontSize: fontSize.sm },
	confirmHint: { color: colors.mutedForeground, fontSize: fontSize.sm },
	input: {
		borderWidth: 1,
		// Meaningful boundary (input field); see LoginScreen's `input` style.
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
		padding: spacing[3],
		fontSize: fontSize.base,
		color: colors.foreground,
		backgroundColor: colors.background,
	},
	dangerButton: {
		backgroundColor: colors.dangerSurface,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
	},
	dangerButtonDisabled: { opacity: 0.5 },
	dangerButtonText: {
		color: colors.dangerText,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	error: { color: colors.dangerText, fontSize: fontSize.sm },
	cancel: { color: colors.mutedForeground, textAlign: 'center', fontSize: fontSize.sm },
}))
