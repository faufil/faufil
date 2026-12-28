import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { cn } from '@/lib/utils'

import { TierBadge, formatAgo } from './admin-pills'
import { type AdoptionOrganization, HEALTH_DOT_CLASS } from './organization-adoption-row'
import { OrganizationStorageCell } from './organization-storage-cell'

// (mockup admin-02) — the columns of the Organisations list: health dot, name (a
// link to the fiche) and tag, Palier, members, Operations, space, last activity.
export function useOrganizationColumns(): DataTableColumn<AdoptionOrganization>[] {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.adoption'
	return [
		{
			key: 'organization',
			header: t(`${key}.columns.organization`),
			cell: (organization) => (
				<span className="flex items-center gap-2.5">
					<span
						className={cn('size-2 shrink-0 rounded-full', HEALTH_DOT_CLASS[organization.health])}
						title={t(`${key}.health.${organization.state}`)}
						aria-hidden
					/>
					<span className="flex min-w-0 flex-col">
						<Link
							to="/instance-admin/organizations/$organizationId"
							params={{ organizationId: organization.id }}
							className="truncate font-medium text-foreground hover:underline"
						>
							{organization.name}
						</Link>
						<span className="truncate text-xs text-muted-foreground">
							{t('instanceAdmin.organizations.tagLine', { tag: organization.tag })}
						</span>
						<span className="sr-only">{t(`${key}.health.${organization.state}`)}</span>
					</span>
				</span>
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
			key: 'storage',
			header: t(`${key}.columns.storage`),
			kind: 'number',
			cell: (organization) => (
				<OrganizationStorageCell
					usedBytes={organization.storageBytes}
					limitBytes={organization.storageLimitBytes}
				/>
			),
		},
		{
			key: 'lastActivity',
			header: t(`${key}.columns.lastActivity`),
			kind: 'number',
			cell: (organization) => formatAgo(t, organization.lastActivityAt),
		},
	]
}
