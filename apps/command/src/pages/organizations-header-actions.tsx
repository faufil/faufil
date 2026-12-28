import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'
import { CreateOrganizationDialog } from './create-organization-dialog'

export function OrganizationsHeaderActions() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: setupStatus } = useQuery(trpc.setup.status.queryOptions())
	// self-service Organization creation is self-hosted-only (the
	// mutation refuses cloud, see organization.ts). Hidden until the deployment mode is
	// known: a button vanishing on cloud is worse than one appearing on self-hosted.
	const canCreateOrganization = setupStatus?.deploymentMode === 'self-hosted'
	// On cloud, an Instance Manager creates an Organization through a
	// creation invitation instead; an ordinary account sees neither affordance.
	const { data: instanceManager } = useQuery(trpc.instanceAdmin.amInstanceManager.queryOptions())
	const canInviteOrganization =
		setupStatus?.deploymentMode === 'cloud' && instanceManager?.isInstanceManager === true

	if (canCreateOrganization) return <CreateOrganizationDialog />
	if (canInviteOrganization) {
		return (
			<Link
				to="/instance-admin/organizations/invitations"
				className="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-sm font-medium hover:bg-muted"
			>
				{t('organizations.inviteNew')}
			</Link>
		)
	}
	return null
}
