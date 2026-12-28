import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { getOrgInviteClaimInfo } from '@/lib/org-invite-api'
import { ClaimForm } from './org-invite-claim-form'

const routeApi = getRouteApi('/org-invite/$inviteId')

export function OrgInvitePage() {
	const { t } = useTranslation()
	const { inviteId } = routeApi.useParams()

	const { data: claimInfo, isLoading } = useQuery({
		queryKey: ['org-invite-claim', inviteId],
		queryFn: () => getOrgInviteClaimInfo(inviteId),
	})

	let content: ReactNode
	let titleKey = 'orgInvite.title'
	if (isLoading) {
		content = <p className="text-sm text-muted-foreground">{t('orgInvite.loading')}</p>
	} else if (!claimInfo) {
		// Consumed, revoked, expired and never-existed read identically: the server never
		// distinguishes them, so the client has nothing more specific to say.
		titleKey = 'orgInvite.invalidTitle'
		content = <p className="text-sm text-destructive">{t('orgInvite.invalidBody')}</p>
	} else {
		return (
			// The form sets its own layout: its second step is wider.
			<ClaimForm inviteId={inviteId} email={claimInfo.email} isTrial={claimInfo.tier === 'TRIAL'} />
		)
	}

	return <AuthLayout title={t(titleKey)}>{content}</AuthLayout>
}
