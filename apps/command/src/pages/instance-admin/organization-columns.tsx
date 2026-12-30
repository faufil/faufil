import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'

import { TierBadge, formatAgo } from './admin-pills'
import {
	OrganizationMembersCell,
	OrganizationNameCell,
	OrganizationState,
} from './organization-cells'
import type { AdoptionOrganization } from './organization-menu'
import { OrganizationStorageCell } from './organization-storage-cell'

// The columns of the Organisations list: logo, name (a link to the fiche) and tag, state,
// Palier, members, Operations, space, last activity.
export function useOrganizationColumns(): DataTableColumn<AdoptionOrganization>[] {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.adoption'
	return [
		{
			key: 'organization',
			header: t(`${key}.columns.organization`),
			cell: (organization) => <OrganizationNameCell organization={organization} />,
		},
		{
			key: 'state',
			header: t(`${key}.columns.state`),
			cell: (organization) => <OrganizationState {...organization} />,
		},
		{
			key: 'tier',
			header: t(`${key}.columns.tier`),
			cell: (organization) => <TierBadge tier={organization.tier} />,
		},
		{
			key: 'members',
			header: t(`${key}.columns.members`),
			cell: (organization) => <OrganizationMembersCell organization={organization} />,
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
