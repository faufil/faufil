import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EntityList } from '@/components/entity-list'
import { SectionHeader } from '@/components/section-header'

import {
	ActiveJoinLinkRow,
	type InvitationRow,
	type JoinLinkRow,
	type ParticipatingOrganizationRow,
	PendingInvitationRow,
	type PublicLinkRow,
} from './dialogs'
import { NoActiveQr } from './participants-empty-states'
import { PublicLinksSection } from './public-links-section'

interface InvitationsTabProps {
	operationId: string
	operationIsTraining: boolean
	joinLinks: JoinLinkRow[] | undefined
	invitations: InvitationRow[] | undefined
	publicLinks: PublicLinkRow[] | undefined
	organizations: ParticipatingOrganizationRow[] | undefined
	canManageOps: boolean
	isOperationAdmin: boolean
}

// "Invitations et QR codes" tab of the Participants section: active QR
// codes (Join Links), pending e-mail invitations, then the public links; No heading over an empty list.
export function InvitationsTab({
	operationId,
	operationIsTraining,
	joinLinks,
	invitations,
	publicLinks,
	organizations,
	canManageOps,
	isOperationAdmin,
}: InvitationsTabProps) {
	const { t } = useTranslation()
	const hasJoinLinks = (joinLinks?.length ?? 0) > 0
	const hasInvitations = (invitations?.length ?? 0) > 0
	// The QR code window is opened from the empty state and creates a QR code, which
	// fills the list: the empty state stays mounted until the window closes.
	const [qrWindowOpen, setQrWindowOpen] = useState(false)
	// Join links are listed for Admin and Editor only: anyone else can't
	// know whether a QR code is active, so they get no « Aucun QR code actif ».
	const showNoActiveQr = canManageOps && ((!hasJoinLinks && !hasInvitations) || qrWindowOpen)

	return (
		<>
			{showNoActiveQr && <NoActiveQr onOpenChange={setQrWindowOpen} />}
			{joinLinks && hasJoinLinks && (
				<>
					<SectionHeader title={t('operationMembers.activeQrTitle')} level="section" />
					<EntityList
						items={joinLinks}
						isLoading={false}
						loadingText=""
						emptyText=""
						renderItem={(link) => (
							<ActiveJoinLinkRow
								link={link}
								organizationName={
									organizations?.find((org) => org.id === link.organizationId)?.name ?? null
								}
								canManage={canManageOps}
							/>
						)}
					/>
				</>
			)}
			{invitations && hasInvitations && (
				<>
					<SectionHeader title={t('operationMembers.pendingTitle')} level="section" />
					<EntityList
						items={invitations}
						isLoading={false}
						loadingText=""
						emptyText=""
						renderItem={(invitation) => (
							<PendingInvitationRow
								invitation={invitation}
								operationId={operationId}
								canManage={canManageOps}
							/>
						)}
					/>
				</>
			)}
			<PublicLinksSection
				operationId={operationId}
				operationIsTraining={operationIsTraining}
				isOperationAdmin={isOperationAdmin}
				publicLinks={publicLinks}
			/>
		</>
	)
}
