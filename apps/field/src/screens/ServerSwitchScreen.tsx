import { useTranslation } from 'react-i18next'
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'

import { SubmitButton } from '../components/SubmitButton'
import { Text } from '../components/Text'
import {
	type ServerSwitchFailure,
	type ServerSwitchRequest,
	useJoinLinkServerSwitch,
} from '../hooks/useJoinLinkServerSwitch'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { useServerProfile } from '../lib/server-profile'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	request: ServerSwitchRequest
	hasSession: boolean
	// "Annuler": the link is forgotten, the server stays as it is.
	onCancel: () => void
}

const FAILURE_KEYS: Record<ServerSwitchFailure, string> = {
	tracking: 'field.serverSwitch.trackingInProgress',
	unreachable: 'auth.serverCustomUnreachable',
	'not-navis': 'auth.serverCustomNotNavis',
}

// Shown over whatever screen is open when a join link names another server, before
// any request goes to it. Laid over the navigator rather than routed: it can arrive while
// signed in or out, on any screen, and must not unmount what is under it until confirmed.
export function ServerSwitchScreen({ request, hasSession, onCancel }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	const { profile } = useServerProfile()
	const { checking, failure, confirm } = useJoinLinkServerSwitch(request, hasSession)
	const activeHost = profile.apiUrl.replace(/^https?:\/\//, '')
	const canRetry = failure === 'unreachable' || failure === 'not-navis'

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
						{t('field.serverSwitch.title')}
					</Text>
					<Text style={styles.host} selectable>
						{request.server.host}
					</Text>
					<Text style={styles.body}>{t('field.serverSwitch.body')}</Text>
					{hasSession && (
						<Text style={styles.body}>{t('field.serverSwitch.signOut', { host: activeHost })}</Text>
					)}
					{failure && <Text style={styles.error}>{t(FAILURE_KEYS[failure])}</Text>}
					<SubmitButton
						label={t(canRetry ? 'field.entryError.retry' : 'field.serverSwitch.continue')}
						submitting={checking}
						onPress={() => void confirm()}
						style={styles.button}
						textStyle={styles.buttonText}
						indicatorColor={colors.primaryForeground}
					/>
					<TouchableOpacity onPress={onCancel} accessibilityRole="button" disabled={checking}>
						<Text style={styles.backLink}>{t('field.serverSwitch.cancel')}</Text>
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
	host: {
		fontSize: fontSize.xl,
		fontFamily: fontFamily.semibold,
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
