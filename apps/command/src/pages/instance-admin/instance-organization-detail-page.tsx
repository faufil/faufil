import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { CalendarClock, ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { BlockedNotice } from './block-organization-button'
import { OrganizationFicheHeader } from './organization-fiche-header'
import { MembersTable } from './organization-fiche-tables'
import { OrganizationInfoCard } from './organization-info-card'
import { OrganizationSpaceCard } from './organization-space-card'
import { OwnedOperationsTable } from './owned-operations-table'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getOrganization']>

const routeApi = getRouteApi('/app-layout/instance-admin/organizations/$organizationId')

// An Organization's fiche for an Instance Manager: on the left the Operations it owns, then its
// members; on the right the space it uses, then its details. Not audited: names and roles are
// structural metadata, not the Journal.
export function InstanceOrganizationDetailPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { organizationId } = routeApi.useParams()
	const { data, isLoading, isError, refetch } = useQuery(
		trpc.instanceAdmin.getOrganization.queryOptions({ organizationId }),
	)

	return (
		<section className="flex flex-col gap-4">
			<Link
				to="/instance-admin/organizations"
				className="flex w-fit items-center gap-1 text-sm text-primary"
			>
				<ChevronLeft className="size-4" aria-hidden />
				{t('instanceAdmin.organizations.detail.back')}
			</Link>
			{isLoading || isError || !data ? (
				<QueryState
					isLoading={isLoading}
					isError={isError}
					onRetry={() => void refetch()}
					isEmpty={!data}
					loadingLabel={t('instanceAdmin.organizations.loading')}
					errorLabel={t('instanceAdmin.organizations.detail.loadError')}
					emptyLabel={t('instanceAdmin.organizations.detail.notFound')}
				/>
			) : (
				<OrganizationFiche organization={data} />
			)}
		</section>
	)
}

function OrganizationFiche({ organization }: { organization: Detail }) {
	const { t, i18n } = useTranslation()

	return (
		<>
			<OrganizationFicheHeader organization={organization} />
			{organization.blockedAt && <BlockedNotice blockedAt={organization.blockedAt} />}

			{organization.trialDeletionAt && (
				<p className="flex items-center gap-2 rounded-lg bg-warning/25 px-4 py-2.5 text-sm">
					<CalendarClock className="size-4 shrink-0" aria-hidden />
					{t('instanceAdmin.organizations.detail.trialDeletion', {
						date: new Date(organization.trialDeletionAt).toLocaleDateString(i18n.language, {
							dateStyle: 'long',
						}),
					})}
				</p>
			)}

			<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
				<div className="flex min-w-0 flex-col gap-6">
					<OwnedOperationsTable operations={organization.operations} />
					<MembersTable members={organization.members} />
				</div>
				<div className="flex flex-col gap-4">
					<OrganizationSpaceCard organizationId={organization.id} />
					<OrganizationInfoCard organization={organization} />
				</div>
			</div>
		</>
	)
}
