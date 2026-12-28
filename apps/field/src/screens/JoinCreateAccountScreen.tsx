import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import { Text } from '../components/Text'

import { FaufilLogo, WORDMARK_SUBTITLE } from '../components/FaufilLogo'
import { JoinInvitationSummary, ReportAbuseLink } from '../components/JoinInvitationDetails'
import { LanguagePicker } from '../components/LanguagePicker'
import { QueryLoadPlaceholder } from '../components/QueryLoadPlaceholder'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import type { EntryError } from '../lib/entry-error'
import { classifyMissingResource, entryErrorMessageKey } from '../lib/entry-error'
import { useMagicLinkTwoFactorPending } from '../lib/magic-link-two-factor'
import { resolveQueryLoadState } from '../lib/query-load-state'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles } from '../theme'
import {
	JoinCreateAccountForm,
	MagicLinkErrorNotice,
	useJoinFormStyles,
} from './JoinCreateAccountScreen.Form'
import { TwoFactorStep } from './TwoFactorStep'

interface Props {
	// Rendered instead of LoginScreen while a Join Link is pending, signed out.
	joinLinkId: string
	// Same magic-link failure surface as LoginScreen (classified, not a string).
	magicLinkError?: EntryError | null
	// `useMagicLinkDeepLink().retry`, offered when `offersRetry` allows it (a
	// `transport` failure only: nothing reached the server, so a retry is safe).
	onRetryMagicLink?: () => void
	// Releases the pending join link and hands back the login screen. Every
	// state offers it: without it, a logged-out user who had opened any join link could
	// no longer reach sign-in or forgot-password short of killing the app.
	onAbandon: () => void
}

// A person without an account who opens an Operation Join Link
// creates one on the spot: passwordless (email + magic link), and only because
// they hold a valid link (the general signup stays closed). After they verify
// the emailed link, `session` becomes truthy and RootNavigator hands off to the
// existing JoinOperationScreen (explicit-consent join).
export function JoinCreateAccountScreen({
	joinLinkId,
	magicLinkError,
	onRetryMagicLink,
	onAbandon,
}: Props) {
	const joinFormStyles = useJoinFormStyles()
	const styles = useStyles()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	const magicLinkCodeStep = useMagicLinkTwoFactorPending()
	const trpc = useTRPC()
	const {
		data: link,
		status,
		fetchStatus,
		error: linkError,
		refetch: refetchLink,
	} = useQuery(trpc.operationJoinLink.get.queryOptions({ id: joinLinkId }))

	// `resolveQueryLoadState`, not `isPending`: offline the query pauses, and
	// `isPending` alone kept a cold start with no network on a spinner forever.
	const loadState = resolveQueryLoadState({ status, fetchStatus })
	if (loadState === 'loading' || loadState === 'paused') {
		return <QueryLoadPlaceholder state={loadState} onRetry={() => refetchLink()} />
	}

	// Unknown, revoked, or the Operation has closed — the three dead ends the field
	// report ran into, each of which used to render with no way forward at all.
	// Same distinction as the join screen: a link that came back revoked or
	// closed is dead; a read that failed is a liaison problem worth retrying.
	if (!link || link.revokedAt || link.operationClosed) {
		const entryError =
			link && (link.revokedAt || link.operationClosed)
				? ({ family: 'dead-link' } as const)
				: classifyMissingResource(linkError)
		return (
			<View style={[styles.container, { paddingTop: safeAreaTopInset + spacing[6] }]}>
				<View style={styles.formCard}>
					<Text style={joinFormStyles.error}>{t(entryErrorMessageKey(entryError))}</Text>
					<TouchableOpacity
						onPress={onAbandon}
						accessibilityRole="button"
						accessibilityLabel={t('field.joinCreateAccount.backToLogin')}
					>
						<Text style={joinFormStyles.backLink}>{t('field.joinCreateAccount.backToLogin')}</Text>
					</TouchableOpacity>
				</View>
			</View>
		)
	}

	return (
		// name/email/submit stacked under a card at growing font scales could
		// exceed the viewport with no way to reach "Continuer"; ScrollView (flexGrow
		// content, same idiom as LoginScreen's own) keeps today's layout when it fits,
		// and only scrolls once it doesn't.
		<View style={styles.container}>
			<ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
				<View style={[styles.banner, { paddingTop: safeAreaTopInset + spacing[6] }]}>
					<View style={styles.languagePickerSlot}>
						<LanguagePicker variant="onPrimary" />
					</View>
					<FaufilLogo variant="onPrimary" />
					<Text style={styles.tagline}>{WORDMARK_SUBTITLE}</Text>
				</View>
				<View style={styles.formCard}>
					{/* Same blocks as the join screen, before the account exists. */}
					<JoinInvitationSummary invitation={link} />

					{magicLinkError ? (
						<MagicLinkErrorNotice error={magicLinkError} onRetry={onRetryMagicLink} />
					) : null}
					{/* The join resumes once the code opens the session. */}
					{magicLinkCodeStep ? (
						<TwoFactorStep />
					) : (
						<JoinCreateAccountForm joinLinkId={joinLinkId} />
					)}
					{/* Present whether or not the link is usable: holding a valid one
				    must not remove sign-in and forgot-password from reach either. */}
					<TouchableOpacity
						onPress={onAbandon}
						accessibilityRole="button"
						accessibilityLabel={t('field.joinCreateAccount.backToLogin')}
					>
						<Text style={joinFormStyles.backLink}>{t('field.joinCreateAccount.backToLogin')}</Text>
					</TouchableOpacity>
					<ReportAbuseLink invitation={link} />
				</View>
			</ScrollView>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	scrollContent: { flexGrow: 1 },
	banner: {
		backgroundColor: colors.brandSurface,
		alignItems: 'center',
		paddingBottom: spacing[10],
		paddingHorizontal: spacing[4],
		gap: spacing[1],
	},
	languagePickerSlot: { alignSelf: 'flex-end', marginBottom: spacing[2] },
	tagline: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
		color: colors.onBrand,
	},
	formCard: {
		marginTop: -spacing[6],
		marginHorizontal: spacing[4],
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		padding: spacing[5],
		gap: spacing[3],
		...shadow.md,
	},
}))
