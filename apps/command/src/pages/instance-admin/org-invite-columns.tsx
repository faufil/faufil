import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { OrganizationAvatar } from '@/components/organization-avatar'
import { Button } from '@/components/ui/button'
import type { RouterOutputs } from '@/lib/trpc'

import { InviteStatusBadge, TierBadge } from './admin-pills'

export type Invite = RouterOutputs['organizationProvisioningInvite']['list'][number]

const key = 'instanceAdmin.orgInvites'

// The recipient. Once used, the invitation shows the Organization it created, its logo
// decorative, with the address under it.
function RecipientCell({ invite }: { invite: Invite }) {
	if (invite.status !== 'used' || !invite.organizationName) {
		return <span className="font-medium">{invite.email}</span>
	}
	return (
		<span className="flex items-center gap-3">
			<span aria-hidden className="flex shrink-0">
				<OrganizationAvatar
					tag={invite.organizationTag ?? invite.organizationName}
					logoUrl={invite.organizationLogoUrl}
				/>
			</span>
			<span className="flex min-w-0 flex-col">
				<span className="truncate font-medium">{invite.organizationName}</span>
				<span className="truncate text-xs text-muted-foreground">{invite.email}</span>
			</span>
		</span>
	)
}

// « Renvoyer » opens the invitation window filled with the same address and Palier, as
// « À traiter » does. Nothing is sent before the window is confirmed.
function ResendButton({ invite }: { invite: Invite }) {
	const { t } = useTranslation()
	return (
		<Button asChild variant="outline" size="sm">
			<Link
				to="/instance-admin/organizations/invitations"
				search={{ create: true, email: invite.email, tier: invite.tier }}
				aria-label={t(`${key}.resendLabel`, { email: invite.email })}
			>
				{t(`${key}.resend`)}
			</Link>
		</Button>
	)
}

export function useInviteColumns(): DataTableColumn<Invite>[] {
	const { t, i18n } = useTranslation()
	return [
		{
			key: 'email',
			header: t(`${key}.columns.email`),
			cell: (invite) => <RecipientCell invite={invite} />,
		},
		{
			key: 'tier',
			header: t(`${key}.columns.tier`),
			cell: (invite) => <TierBadge tier={invite.tier} />,
		},
		{
			key: 'status',
			header: t(`${key}.columns.status`),
			cell: (invite) => <InviteStatusBadge status={invite.status} />,
		},
		{
			key: 'expiresAt',
			header: t(`${key}.columns.expiresAt`),
			kind: 'number',
			cell: (invite) =>
				invite.status === 'pending' || invite.status === 'expired'
					? new Date(invite.expiresAt).toLocaleDateString(i18n.language, {
							day: '2-digit',
							month: '2-digit',
						})
					: '—',
		},
		{
			key: 'createdBy',
			header: t(`${key}.columns.createdBy`),
			cell: (invite) => invite.createdByName ?? invite.createdByEmail ?? '—',
		},
		{
			key: 'resend',
			header: <span className="sr-only">{t(`${key}.resend`)}</span>,
			className: 'w-px',
			cell: (invite) => (invite.status === 'expired' ? <ResendButton invite={invite} /> : null),
		},
	]
}
