import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { CalendarClock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { TierBadge } from './admin-pills'
import { BlockOrganizationButton, BlockedNotice } from './block-organization-button'
import { ChangeTierButton } from './change-tier-button'
import { MembersTable, OwnedOperationsTable } from './organization-fiche-tables'
import { OrganizationSpaceCard } from './organization-space-card'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getOrganization']>

const routeApi = getRouteApi('/app-layout/instance-admin/organizations/$organizationId')

const initials = (name: string) =>
	name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => word[0]?.toUpperCase())
		.join('')

// Laid out as mockup admin-03: an Organization's fiche
// for an Instance Manager member of no Organization. Its members with their role, the
// Operations it owns, the space it uses. Deliberately NOT audited: names
// and roles are structural metadata, not the Journal.
export function InstanceOrganizationDetailPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { organizationId } = routeApi.useParams()
	const { data, isLoading, isError, refetch } = useQuery(
		trpc.instanceAdmin.getOrganization.queryOptions({ organizationId }),
	)

	return (
		<section className="flex flex-col gap-4">
			<Link to="/instance-admin/organizations" className="w-fit text-sm text-primary">
				← {t('instanceAdmin.organizations.detail.back')}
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
	const key = 'instanceAdmin.organizations.detail'
	const date = (value: Date | string) => new Date(value).toLocaleDateString(i18n.language)
	const invite = organization.provisioningInvites.find((row) => row.status === 'used')
	const inviter = invite?.createdByName ?? invite?.createdByEmail

	return (
		<>
			<header className="flex flex-wrap items-center gap-4">
				<span
					aria-hidden
					className="flex size-11 items-center justify-center rounded-lg bg-muted font-semibold"
				>
					{initials(organization.name)}
				</span>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<div className="flex items-center gap-2">
						<h2 className="truncate text-xl font-semibold">{organization.name}</h2>
						<TierBadge tier={organization.tier} />
					</div>
					<p className="text-sm text-muted-foreground">
						{inviter
							? t(`${key}.createdByInvite`, {
									tag: organization.tag,
									date: date(organization.createdAt),
									name: inviter,
								})
							: t(`${key}.createdOn`, {
									tag: organization.tag,
									date: date(organization.createdAt),
								})}
					</p>
				</div>
				<ChangeTierButton organizationId={organization.id} tier={organization.tier} />
				<BlockOrganizationButton organization={organization} />
			</header>
			{organization.blockedAt && <BlockedNotice blockedAt={organization.blockedAt} />}

			{organization.trialDeletionAt && (
				<p className="flex items-center gap-2 rounded-lg bg-warning/25 px-4 py-2.5 text-sm">
					<CalendarClock className="size-4 shrink-0" aria-hidden />
					{t(`${key}.trialDeletion`, {
						date: new Date(organization.trialDeletionAt).toLocaleDateString(i18n.language, {
							dateStyle: 'long',
						}),
					})}
				</p>
			)}

			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
				<div className="flex flex-col gap-4">
					<MembersTable members={organization.members} />
					<OwnedOperationsTable operations={organization.operations} />
				</div>
				<div>
					<OrganizationSpaceCard organizationId={organization.id} />
				</div>
			</div>
		</>
	)
}
