import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import {
	CompleteShellAccountForm,
	readInvitationCode,
} from '@/components/complete-shell-account-form'
import { InstallFieldAppNotice } from '@/components/install-field-app-notice'
import { RoleBadge } from '@/components/role-badge'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { useTRPC } from '@/lib/trpc'

const routeApi = getRouteApi('/organization-invitations/$invitationId')

function AcceptDeclineForm({
	invitationId,
	role,
	organizationName,
}: {
	invitationId: string
	role: string
	organizationName: string
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [outcome, setOutcome] = useState<'accepted' | 'declined' | null>(null)

	const accept = useMutation(trpc.organizationInvitation.accept.mutationOptions())
	const decline = useMutation(trpc.organizationInvitation.decline.mutationOptions())

	if (outcome === 'accepted') {
		return (
			<div className="flex flex-col gap-4">
				<p className="text-sm text-muted-foreground">{t('invitations.organizationAccepted')}</p>
				<Button asChild className="w-full">
					<Link to="/">{t('organizations.title')}</Link>
				</Button>
				<InstallFieldAppNotice variant="subtle" />
			</div>
		)
	}

	if (outcome === 'declined') {
		return <p className="text-sm text-muted-foreground">{t('invitations.declined')}</p>
	}

	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm">{t('invitations.organizationSummary', { organizationName })}</p>
			<RoleBadge role={role as 'ADMIN' | 'EDITOR' | 'MEMBER'} />
			<InstallFieldAppNotice variant="subtle" />
			<div className="flex gap-2">
				<Button
					disabled={accept.isPending}
					onClick={async () => {
						await accept.mutateAsync({ id: invitationId })
						setOutcome('accepted')
					}}
				>
					{t('invitations.accept')}
				</Button>
				<Button
					variant="outline"
					disabled={decline.isPending}
					onClick={async () => {
						await decline.mutateAsync({ id: invitationId })
						setOutcome('declined')
					}}
				>
					{t('invitations.decline')}
				</Button>
			</div>
		</div>
	)
}

export function OrganizationInvitationPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { invitationId } = routeApi.useParams()
	const { data: session } = authClient.useSession()

	const { data: invitation, isLoading } = useQuery(
		trpc.organizationInvitation.get.queryOptions({ id: invitationId }),
	)
	const complete = useMutation(trpc.organizationInvitation.completeShellAccount.mutationOptions())
	const code = readInvitationCode()

	let content: ReactNode
	if (isLoading) {
		content = <p className="text-sm text-muted-foreground">{t('operations.loading')}</p>
	} else if (!invitation) {
		content = <p className="text-sm text-destructive">{t('invitations.notFound')}</p>
	} else if (invitation.status === 'EXPIRED' || new Date(invitation.expiresAt) < new Date()) {
		content = <p className="text-sm text-destructive">{t('invitations.expired')}</p>
	} else if (invitation.status === 'CANCELLED') {
		content = <p className="text-sm text-destructive">{t('invitations.cancelled')}</p>
	} else if (invitation.status !== 'PENDING') {
		content = <p className="text-sm text-muted-foreground">{t('invitations.alreadyHandled')}</p>
	} else if (invitation.isShellAccount && code) {
		content = (
			<CompleteShellAccountForm
				idPrefix="org-shell-account"
				returnTo={`/organization-invitations/${invitationId}`}
				complete={(input) => complete.mutateAsync({ invitationId, code, ...input })}
			/>
		)
	} else if (!session || session.user.email.toLowerCase() !== invitation.email) {
		content = (
			<div className="flex flex-col gap-4">
				<p className="text-sm text-muted-foreground">{t('invitations.loginToContinue')}</p>
				<Button asChild className="w-full">
					<Link to="/login" search={{ returnTo: `/organization-invitations/${invitationId}` }}>
						{t('auth.submit')}
					</Link>
				</Button>
			</div>
		)
	} else {
		content = (
			<AcceptDeclineForm
				invitationId={invitationId}
				role={invitation.role}
				organizationName={invitation.organizationName}
			/>
		)
	}

	return <AuthLayout title={t('invitations.title')}>{content}</AuthLayout>
}
