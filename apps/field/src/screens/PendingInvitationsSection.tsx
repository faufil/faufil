import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { InvitationRow } from '../components/InvitationRow'
import { Text } from '../components/Text'
import { TrialInvitationSheet } from '../components/TrialInvitationSheet'
import { useLiaisonState } from '../hooks/useLiaison'
import { runLiaisonGatedAction } from '../lib/mutation-liaison-feedback'
import type { RouterOutputs } from '../lib/trpc'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'

type InvitationListItem = RouterOutputs['operationInvitation']['listMine'][number]
type OrgInvitationListItem = RouterOutputs['organizationInvitation']['listMine'][number]

// The two feedback keys a row's action can land on (`runLiaisonGatedAction`): no
// Liaison, or a server refusal, nothing finer.
const FEEDBACK_KEYS = {
	offline: 'invitations.offlineCannotAct',
	failed: 'invitations.actionFailed',
}

// An Operation Invitation or an Organization Invitation
// accepted/declined right here, no email round-trip through the App PC
// (my-operations-page.tsx / organization-invitation-page.tsx are the precedents this
// mirrors: they share the procedures and invalidate-on-accept). No server change: both
// `listMine`/`accept`/`decline` triplets already exist.
//
// Explicit consent only: no offline queuing, no optimistic update. Each half
// renders nothing while its own `listMine` has no data, which covers "hors Liaison".
//
// `accept`/`decline` check the Liaison first (`runLiaisonGatedAction`): a mutation
// fired with no transport used to pause forever instead of failing.
//
// Organization invitations render above Operation invitations: joining the
// Organization is the precondition for ever being handed an Operation.
//
// Extracted out of OperationPickerScreen.tsx for the file-size ratchet.
export function PendingInvitationsSection() {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const { data: orgInvitations } = useQuery(trpc.organizationInvitation.listMine.queryOptions())
	const { data: invitations } = useQuery(trpc.operationInvitation.listMine.queryOptions())

	// Pre-Operation screen (OperationPickerScreen) — same call as LoginScreen's own
	// `useLiaisonState(false)`.
	const liaison = useLiaisonState(false)
	const offline = liaison.status === 'lost'
	// One feedback line for the whole section, fed by whichever action last ran.
	const [feedbackKey, setFeedbackKey] = useState<string | null>(null)
	// A trial invitation shows what joining shares before « Rejoindre ».
	const [reviewing, setReviewing] = useState<InvitationListItem | null>(null)

	const acceptOrg = useMutation(
		trpc.organizationInvitation.accept.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.organizationInvitation.listMine.queryKey(),
				})
				// In case an Operation assignment was already waiting server-side
				// for this membership to exist; accepting the Organization itself never
				// grants an Operation on its own.
				queryClient.invalidateQueries({ queryKey: trpc.operationMember.listMine.queryKey() })
			},
		}),
	)
	const declineOrg = useMutation(
		trpc.organizationInvitation.decline.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.organizationInvitation.listMine.queryKey(),
				}),
		}),
	)

	const accept = useMutation(
		trpc.operationInvitation.accept.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.operationInvitation.listMine.queryKey(),
				})
				// So the just-accepted Operation appears in the list below without any
				// further gesture (acceptance criterion) or app restart.
				queryClient.invalidateQueries({ queryKey: trpc.operationMember.listMine.queryKey() })
			},
		}),
	)
	const decline = useMutation(
		trpc.operationInvitation.decline.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.operationInvitation.listMine.queryKey(),
				}),
		}),
	)

	const hasOrgInvitations = Boolean(orgInvitations && orgInvitations.length > 0)
	const hasInvitations = Boolean(invitations && invitations.length > 0)
	if (!hasOrgInvitations && !hasInvitations) return null

	// One closure per mutation, built once per render.
	const handleAcceptOrg = (id: string) =>
		runLiaisonGatedAction(offline, FEEDBACK_KEYS, setFeedbackKey, (onError) =>
			acceptOrg.mutate({ id }, { onError }),
		)
	const handleDeclineOrg = (id: string) =>
		runLiaisonGatedAction(offline, FEEDBACK_KEYS, setFeedbackKey, (onError) =>
			declineOrg.mutate({ id }, { onError }),
		)
	const handleAccept = (id: string) =>
		runLiaisonGatedAction(offline, FEEDBACK_KEYS, setFeedbackKey, (onError) =>
			accept.mutate({ id }, { onError }),
		)
	const handleDecline = (id: string) =>
		runLiaisonGatedAction(offline, FEEDBACK_KEYS, setFeedbackKey, (onError) =>
			decline.mutate({ id }, { onError }),
		)

	return (
		<View style={styles.invitationsSection}>
			<Text style={styles.invitationsTitle}>{t('invitations.pendingTitle')}</Text>
			{feedbackKey && <Text style={styles.feedback}>{t(feedbackKey)}</Text>}
			{orgInvitations?.map((invitation: OrgInvitationListItem) => (
				<InvitationRow
					key={invitation.id}
					kindLabel={t('invitations.kindOrganization')}
					kindBackgroundColor={colors.infoSurface}
					kindTextColor={colors.infoText}
					title={invitation.organizationName}
					roleLabel={t(`organizationMembers.role.${invitation.role}`)}
					onAccept={() => handleAcceptOrg(invitation.id)}
					onDecline={() => handleDeclineOrg(invitation.id)}
					isAccepting={acceptOrg.isPending && acceptOrg.variables?.id === invitation.id}
					isDeclining={declineOrg.isPending && declineOrg.variables?.id === invitation.id}
				/>
			))}
			{invitations?.map((invitation: InvitationListItem) => (
				<InvitationRow
					key={invitation.id}
					kindLabel={t('invitations.kindOperation')}
					kindBackgroundColor={colors.muted}
					kindTextColor={colors.neutralStrong}
					title={invitation.operationName}
					roleLabel={t(`operationMembers.role.${invitation.role}`)}
					onAccept={() =>
						invitation.trial ? setReviewing(invitation) : handleAccept(invitation.id)
					}
					onDecline={() => handleDecline(invitation.id)}
					isAccepting={accept.isPending && accept.variables?.id === invitation.id}
					isDeclining={decline.isPending && decline.variables?.id === invitation.id}
				/>
			))}
			<TrialInvitationSheet
				invitation={reviewing}
				onClose={() => setReviewing(null)}
				onJoin={() => {
					if (reviewing) handleAccept(reviewing.id)
					setReviewing(null)
				}}
			/>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	// Pending Operation Invitations, above the Operation list (or above the
	// empty-state message when there are none yet).
	invitationsSection: { marginBottom: spacing[3] },
	invitationsTitle: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
		marginBottom: spacing[2],
	},
	// One feedback line for whichever action last ran, same treatment as
	// PoiDestinationSheet's own `feedback` style.
	feedback: {
		fontSize: fontSize.sm,
		color: colors.mutedForeground,
		marginBottom: spacing[2],
	},
}))
