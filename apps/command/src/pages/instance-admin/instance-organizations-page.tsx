import {
	type OrganizationAdoptionSort,
	type OrganizationTier,
	organizationAdoptionSortSchema,
} from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { filterOrganizations } from '@/lib/filter-organizations'
import { useTRPC } from '@/lib/trpc'
import { useShowMore } from '@/lib/use-show-more'

import { AdminPageHeader } from './admin-page-header'
import { InviteOrganizationAction } from './invite-organization-action'
import { useOrganizationColumns } from './organization-columns'
import { OrganizationMenu } from './organization-menu'

const routeApi = getRouteApi('/app-layout/instance-admin/organizations/')

// (mockup admin-02) — every Organization of the instance in the shared table: a
// search on the name or the tag, one chip per Palier with its count, and the sort on the
// right. Sort and Palier live in the address so they survive a visit to a fiche.
export function InstanceOrganizationsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const { sort = 'risk', tier } = routeApi.useSearch()
	const [search, setSearch] = useState('')
	const columns = useOrganizationColumns()

	const { data: allRows, isLoading } = useQuery(
		trpc.instanceAdmin.listOrganizationAdoption.queryOptions({ sort }),
	)

	function setFilters(next: { sort?: OrganizationAdoptionSort; tier?: OrganizationTier | null }) {
		navigate({
			to: '.',
			search: (prev) => {
				const nextSort = next.sort ?? prev.sort
				const nextTier = next.tier === undefined ? prev.tier : (next.tier ?? undefined)
				return { sort: nextSort === 'risk' ? undefined : nextSort, tier: nextTier }
			},
			replace: true,
		})
	}

	const { rows, total, counts } = filterOrganizations(allRows ?? [], search, tier)
	const shown = useShowMore(rows)

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader
				title={t('instanceAdmin.nav.organizations')}
				count={allRows?.length}
				action={<InviteOrganizationAction />}
			/>
			<FilterBar
				search={{
					value: search,
					onChange: setSearch,
					placeholder: t('instanceAdmin.organizations.searchPlaceholder'),
				}}
				chipsLabel={t('instanceAdmin.organizations.tierFilterLabel')}
				chips={[
					{
						key: 'all',
						label: t('instanceAdmin.organizations.allTiers'),
						count: total,
						active: !tier,
						onSelect: () => setFilters({ tier: null }),
					},
					...(['TRIAL', 'FREE', 'PAID'] as const).map((value) => ({
						key: value,
						label: t(`instanceAdmin.organizations.tier.${value}`),
						count: counts[value],
						active: tier === value,
						onSelect: () => setFilters({ tier: value }),
					})),
				]}
				sort={{
					label: t('instanceAdmin.organizations.directory.sortLabel'),
					value: sort,
					options: organizationAdoptionSortSchema.options.map((option) => ({
						value: option,
						label: t(`instanceAdmin.organizations.directory.sort.${option}`),
					})),
					onChange: (value) => setFilters({ sort: organizationAdoptionSortSchema.parse(value) }),
				}}
			/>

			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t('instanceAdmin.organizations.loading')}</p>
			) : !allRows || allRows.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					{t('instanceAdmin.organizations.adoption.empty')}
				</p>
			) : rows.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t('instanceAdmin.organizations.noMatch')}</p>
			) : (
				<DataTable
					columns={columns}
					rows={shown.visible}
					rowKey={(organization) => organization.id}
					actions={(organization) => <OrganizationMenu organization={organization} />}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}
			{shown.hasMore && (
				<Button variant="outline" size="sm" className="self-center" onClick={shown.showMore}>
					{t('instanceAdmin.table.showMore')}
				</Button>
			)}
		</section>
	)
}
