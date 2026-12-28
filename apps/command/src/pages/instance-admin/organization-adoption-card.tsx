import { formatAgeSince } from '@faufil/i18n'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { DataTable, type DataTableColumn } from '@/components/data-table'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { TierBadge } from './admin-pills'
import {
	type AdoptionOrganization,
	HEALTH_DOT_CLASS,
	OrganizationMenu,
} from './organization-adoption-row'

// "Adoption par Organisation", last block of the Vue d'ensemble,
// in the shared table (mockup admin-01). Same 30 s cadence as the rest of
// the page.
const ORGANIZATION_ADOPTION_REFRESH_INTERVAL_MS = 30_000
const OVERVIEW_ROW_LIMIT = 6

function useAdoptionColumns(): DataTableColumn<AdoptionOrganization>[] {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.adoption'
	return [
		{
			key: 'organization',
			header: t(`${key}.columns.organization`),
			cell: (organization) => (
				<span className="flex items-center gap-2 font-medium">
					<span
						className={cn('size-2 shrink-0 rounded-full', HEALTH_DOT_CLASS[organization.health])}
						aria-hidden
					/>
					{organization.name}
				</span>
			),
		},
		{
			key: 'state',
			header: t(`${key}.columns.state`),
			cell: (organization) => (
				<span className="text-muted-foreground">{t(`${key}.health.${organization.state}`)}</span>
			),
		},
		{
			key: 'tier',
			header: t(`${key}.columns.tier`),
			cell: (organization) => <TierBadge tier={organization.tier} />,
		},
		{
			key: 'members',
			header: t(`${key}.columns.members`),
			kind: 'number',
			cell: (organization) => organization.memberCount,
		},
		{
			key: 'operations',
			header: t(`${key}.columns.operations`),
			kind: 'number',
			cell: (organization) => organization.operationCount,
		},
		{
			key: 'freshAssets',
			header: t(`${key}.columns.freshAssets`),
			kind: 'number',
			cell: (organization) =>
				organization.totalAssets === 0
					? t(`${key}.freshAssets.none`)
					: t(`${key}.freshAssets.ratio`, {
							fresh: organization.freshAssets,
							total: organization.totalAssets,
						}),
		},
		{
			key: 'lastActivity',
			header: t(`${key}.columns.lastActivity`),
			kind: 'number',
			cell: (organization) =>
				organization.lastActivityAt
					? t(`${key}.ago`, { age: formatAgeSince(t, new Date(organization.lastActivityAt)) })
					: t(`${key}.never`),
		},
	]
}

export function OrganizationAdoptionCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const columns = useAdoptionColumns()
	const { data: allRows, isLoading } = useQuery(
		trpc.instanceAdmin.listOrganizationAdoption.queryOptions(
			{ sort: 'risk' },
			{ refetchInterval: ORGANIZATION_ADOPTION_REFRESH_INTERVAL_MS },
		),
	)
	const rows = allRows?.slice(0, OVERVIEW_ROW_LIMIT)

	return (
		<section data-testid="organization-adoption-card" className="flex flex-col gap-3">
			<div className="flex items-baseline gap-3">
				<h2 className="text-lg font-semibold">{t('instanceAdmin.organizations.adoption.title')}</h2>
				<span className="text-sm text-muted-foreground">
					{t('instanceAdmin.organizations.adoption.subtitle')}
				</span>
				<Link
					to="/instance-admin/organizations"
					className="ml-auto text-sm text-primary underline underline-offset-4"
				>
					{t('instanceAdmin.organizations.adoption.seeAll')}
				</Link>
			</div>
			{isLoading ? (
				<p className="text-sm text-muted-foreground">
					{t('instanceAdmin.organizations.adoption.loading')}
				</p>
			) : !rows || rows.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					{t('instanceAdmin.organizations.adoption.empty')}
				</p>
			) : (
				<DataTable
					columns={columns}
					rows={rows}
					rowKey={(organization) => organization.id}
					actions={(organization) => <OrganizationMenu organization={organization} />}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}
		</section>
	)
}
