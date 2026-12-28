import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { EntityGrid } from '@/components/entity-grid'
import { PageTitle } from '@/components/page-title'
import { useTRPC } from '@/lib/trpc'
import { OrganizationCard } from '@/pages/organization-card'
import { OrganizationsHeaderActions } from '@/pages/organizations-header-actions'

export function OrganizationsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: organizations, isLoading } = useQuery(trpc.organization.list.queryOptions())

	return (
		<div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-col gap-1">
					<PageTitle title={t('organizations.title')} />
					<p className="text-sm text-muted-foreground">
						{t('organizationWorkspace.list.description')}
					</p>
				</div>
				<OrganizationsHeaderActions />
			</div>

			<EntityGrid
				items={organizations}
				isLoading={isLoading}
				loadingText={t('organizations.loading')}
				emptyText={t('organizations.empty')}
				renderItem={(organization) => <OrganizationCard organization={organization} />}
			/>
		</div>
	)
}
