import { useTranslation } from 'react-i18next'

import { OrganizationAvatar } from '@/components/organization-avatar'
import type { RouterOutputs } from '@/lib/trpc'

import { TierBadge, formatAgo } from './admin-pills'
import { BlockOrganizationButton } from './block-organization-button'
import { ChangeTierButton } from './change-tier-button'
import { OrganizationState } from './organization-cells'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getOrganization']>

// The top of an Organisation's fiche: its 56 px logo (decorative), its name, Palier and state,
// and one line that sums it up.
export function OrganizationFicheHeader({ organization }: { organization: Detail }) {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.detail'
	const counts = {
		members: t(`${key}.memberCount`, { count: organization.members.length }),
		operations: t(`${key}.operationCount`, { count: organization.operations.length }),
	}

	return (
		<header className="flex flex-wrap items-center gap-4">
			<span aria-hidden className="flex shrink-0">
				<OrganizationAvatar
					tag={organization.tag}
					logoUrl={organization.logoUrl}
					size="lg"
					className="size-14 rounded-xl"
				/>
			</span>
			<div className="flex min-w-0 flex-1 flex-col gap-1">
				<div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
					<h1 className="font-heading min-w-0 truncate text-2xl font-semibold">
						{organization.name}
					</h1>
					<TierBadge tier={organization.tier} />
					<OrganizationState health={organization.health} state={organization.state} />
				</div>
				<p className="text-sm text-muted-foreground">
					{organization.lastActivityAt
						? t(`${key}.summary`, {
								...counts,
								ago: formatAgo(t, organization.lastActivityAt),
							})
						: t(`${key}.summaryNoActivity`, counts)}
				</p>
			</div>
			<ChangeTierButton organizationId={organization.id} tier={organization.tier} />
			<BlockOrganizationButton organization={organization} />
		</header>
	)
}
