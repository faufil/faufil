import { useTranslation } from 'react-i18next'
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'

import { SubmitButton } from '../components/SubmitButton'
import { Text } from '../components/Text'
import {
	type AccountSwitchFailure,
	useMagicLinkAccountSwitch,
} from '../hooks/useMagicLinkAccountSwitch'
import type { MagicLinkAccountSwitch } from '../hooks/useMagicLinkDeepLink'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	// The account signed in now, shown so the person knows what they would leave.
	currentEmail: string
	// From useMagicLinkDeepLink. `decline` ("Annuler"): the link is not sent, the session
	// stays as it is.
	accountSwitch: MagicLinkAccountSwitch
}

const FAILURE_KEYS: Record<AccountSwitchFailure, string> = {
	activity: 'field.accountSwitch.activityInProgress',
	'sign-out': 'field.accountSwitch.signOutFailed',
}

// Shown over whatever screen is open when a sign-in link arrives on a phone that
// already has a session. Laid over the navigator like ServerSwitchScreen: it must
// not unmount the live map under it until the person says yes.
export function AccountSwitchScreen({ currentEmail, accountSwitch }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	const { checking, failure, confirm } = useMagicLinkAccountSwitch(accountSwitch)

	return (
		<View style={[StyleSheet.absoluteFill, styles.container]}>
			<ScrollView
				contentContainerStyle={[
					styles.scrollContent,
					{ paddingTop: safeAreaTopInset + spacing[6] },
				]}
			>
				<View style={styles.card}>
					<Text style={styles.title} accessibilityRole="header">
						{t('field.accountSwitch.title')}
					</Text>
					<Text style={styles.body}>{t('field.accountSwitch.body')}</Text>
					{currentEmail !== '' && (
						<Text style={styles.body}>
							{t('field.accountSwitch.signOut', { email: currentEmail })}
						</Text>
					)}
					{failure && <Text style={styles.error}>{t(FAILURE_KEYS[failure])}</Text>}
					<SubmitButton
						label={t('field.accountSwitch.continue')}
						submitting={checking}
						onPress={() => void confirm()}
						style={styles.button}
						textStyle={styles.buttonText}
						indicatorColor={colors.primaryForeground}
					/>
					<TouchableOpacity
						onPress={accountSwitch.decline}
						accessibilityRole="button"
						disabled={checking}
					>
						<Text style={styles.backLink}>{t('field.accountSwitch.cancel')}</Text>
					</TouchableOpacity>
				</View>
			</ScrollView>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { backgroundColor: colors.background },
	scrollContent: { flexGrow: 1 },
	card: {
		marginHorizontal: spacing[4],
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		padding: spacing[5],
		gap: spacing[3],
	},
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	body: { fontSize: fontSize.base, color: colors.foreground },
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
	},
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	error: { color: colors.dangerText, fontSize: fontSize.sm, textAlign: 'center' },
	backLink: {
		color: colors.mutedForeground,
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
		textAlign: 'center',
	},
}))
