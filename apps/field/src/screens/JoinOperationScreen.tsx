import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import { JoinInvitationSummary, ReportAbuseLink } from '../components/JoinInvitationDetails'
import { QueryLoadPlaceholder } from '../components/QueryLoadPlaceholder'
import { SubmitButton } from '../components/SubmitButton'
import { Text } from '../components/Text'

import { useLiaisonState } from '../hooks/useLiaison'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { classifyMissingResource, entryErrorMessageKey, offersRetry } from '../lib/entry-error'
import { runLiaisonGatedAction } from '../lib/mutation-liaison-feedback'
import { resolveQueryLoadState } from '../lib/query-load-state'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	// From RootNavigator: only the Join Link deep link reaches this screen.
	joinLinkId: string
	// Once joined or declined: RootNavigator clears its deep-link state.
	onDone: () => void
}

// Without this guard, an offline join paused and the button spun forever.
const JOIN_FEEDBACK_KEYS = {
	offline: 'field.joinOperation.offlineCannotJoin',
	failed: 'field.joinOperation.joinFailed',
}

// The "Rejoindre" confirm screen: opening the link (scanning
// the QR, or tapping it) is never itself sufficient consent, so nothing is
// written to operation_members until this screen's explicit button tap.
export function JoinOperationScreen({ joinLinkId, onDone }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [joined, setJoined] = useState(false)
	// pre-Operation (this screen precedes ever having one), same call as
	// PendingInvitationsSection's/LoginScreen's own `useLiaisonState(false)`.
	const liaison = useLiaisonState(false)
	const offline = liaison.status === 'lost'
	const [joinFeedbackKey, setJoinFeedbackKey] = useState<string | null>(null)

	const {
		data: link,
		status,
		fetchStatus,
		error: linkError,
		refetch: refetchLink,
	} = useQuery(trpc.operationJoinLink.get.queryOptions({ id: joinLinkId }))

	const join = useMutation(
		trpc.operationJoinLink.join.mutationOptions({
			onSuccess: async () => {
				// The new membership must be visible before onDone() lets
				// RootNavigator land on OperationPicker, or it would show a stale
				// "no Operations yet" list for a moment.
				await queryClient.invalidateQueries({
					queryKey: trpc.operationMember.listMine.queryKey(),
				})
				setJoined(true)
			},
		}),
	)

	// Offline the query pauses; `isPending` alone would spin forever.
	const loadState = resolveQueryLoadState({ status, fetchStatus })
	if (loadState === 'loading' || loadState === 'paused') {
		return <QueryLoadPlaceholder state={loadState} onRetry={() => refetchLink()} />
	}

	// A failed read and a revoked link used to render the same "lien invalide",
	// which told the user to chase their coordinator when a retry was all they needed.
	// A revoked/closed link that *did* come back is unambiguously dead; anything else
	// goes through the shared classifier.
	if (!link || link.revokedAt || link.operationClosed) {
		const entryError =
			link && (link.revokedAt || link.operationClosed)
				? ({ family: 'dead-link' } as const)
				: classifyMissingResource(linkError)
		return (
			<View style={[styles.container, { paddingTop: safeAreaTopInset + spacing[6] }]}>
				<View style={styles.card}>
					<Text style={styles.error}>{t(entryErrorMessageKey(entryError))}</Text>
					{offersRetry(entryError) && (
						<TouchableOpacity
							onPress={() => void refetchLink()}
							accessibilityRole="button"
							accessibilityLabel={t('field.entryError.retry')}
						>
							<Text style={styles.backLink}>{t('field.entryError.retry')}</Text>
						</TouchableOpacity>
					)}
					<TouchableOpacity onPress={onDone} accessibilityRole="button">
						<Text style={styles.backLink}>{t('field.joinOperation.back')}</Text>
					</TouchableOpacity>
				</View>
			</View>
		)
	}

	return (
		// ScrollView with flexGrow content: today's layout when it fits, a scroll
		// once a large font scale pushes « Rejoindre » below the fold.
		<View style={styles.container}>
			<ScrollView
				contentContainerStyle={[
					styles.scrollContent,
					{ paddingTop: safeAreaTopInset + spacing[10] },
				]}
			>
				{/* Who invites, then what joining shares and for how long. */}
				<JoinInvitationSummary invitation={link} />
				<View style={styles.spacer} />
				{joined ? <Text style={styles.success}>{t('field.joinOperation.success')}</Text> : null}
				{/* Fed by `runLiaisonGatedAction`'s own feedbackKey. */}
				{joinFeedbackKey ? <Text style={styles.error}>{t(joinFeedbackKey)}</Text> : null}
				{joined ? (
					<TouchableOpacity
						style={styles.button}
						onPress={onDone}
						accessibilityRole="button"
						accessibilityLabel={t('field.joinOperation.continue')}
					>
						<Text style={styles.buttonText}>{t('field.joinOperation.continue')}</Text>
					</TouchableOpacity>
				) : (
					<>
						{/* The shared « action en cours » button. */}
						<SubmitButton
							label={t('field.joinOperation.confirm')}
							submitting={join.isPending}
							onPress={() =>
								runLiaisonGatedAction(offline, JOIN_FEEDBACK_KEYS, setJoinFeedbackKey, (onError) =>
									join.mutate({ id: joinLinkId }, { onError }),
								)
							}
							style={styles.button}
							textStyle={styles.buttonText}
							indicatorColor={colors.primaryForeground}
						/>
						{/* Writes nothing, like the « Annuler » it replaces. */}
						<TouchableOpacity
							style={styles.declineButton}
							onPress={onDone}
							accessibilityRole="button"
						>
							<Text style={styles.declineText}>{t('field.joinOperation.decline')}</Text>
						</TouchableOpacity>
						<ReportAbuseLink invitation={link} />
					</>
				)}
			</ScrollView>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	scrollContent: {
		flexGrow: 1,
		paddingHorizontal: spacing[5],
		paddingBottom: spacing[6],
		gap: spacing[3],
	},
	spacer: { flexGrow: 1, minHeight: spacing[6] },
	card: {
		marginHorizontal: spacing[4],
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		padding: spacing[5],
		gap: spacing[3],
	},
	success: { color: colors.mutedForeground, fontSize: fontSize.base, textAlign: 'center' },
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		minHeight: 52,
		alignItems: 'center',
		justifyContent: 'center',
	},
	declineButton: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.md,
		backgroundColor: colors.card,
		minHeight: 52,
		alignItems: 'center',
		justifyContent: 'center',
	},
	declineText: {
		color: colors.foreground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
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
