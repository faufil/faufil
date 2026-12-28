import { useTranslation } from 'react-i18next'

import { OrganizationAvatar } from '@/components/organization-avatar'
import { Badge } from '@/components/ui/badge'
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from '@/components/ui/breadcrumb'

interface OwnerOrganizationCrumbProps {
	organizationId: string
	organization:
		| { name: string; tag: string; logoUrl?: string | null; tier?: string }
		| null
		| undefined
}

// The owning Organization in the Operation header: its logo (its sigle without
// one), its name, and « Essai » while it is at the `TRIAL` Palier (07-pendant.png).
export function OwnerOrganizationCrumb({
	organizationId,
	organization,
}: OwnerOrganizationCrumbProps) {
	const { t } = useTranslation()
	return (
		<>
			<BreadcrumbSeparator />
			<BreadcrumbItem>
				<BreadcrumbLink
					to="/organizations/$organizationId"
					params={{ organizationId }}
					className="flex items-center gap-2"
				>
					{organization && (
						<OrganizationAvatar tag={organization.tag} logoUrl={organization.logoUrl} size="sm" />
					)}
					{organization?.name}
				</BreadcrumbLink>
				{organization?.tier === 'TRIAL' && (
					<Badge className="bg-primary-50 text-primary-800 dark:bg-primary-800/40 dark:text-primary-100">
						{t('operations.trialBadge')}
					</Badge>
				)}
			</BreadcrumbItem>
		</>
	)
}
