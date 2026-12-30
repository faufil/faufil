import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { FreshAssetsBar } from '@/components/fresh-assets-bar'
import { OrganizationAvatar } from '@/components/organization-avatar'

import { OperationTypeBadge } from './admin-pills'
import type { Row } from './operation-columns'

// The name opens the fiche. Only a training Operation carries a badge.
export function OperationNameCell({ row }: { row: Row }) {
	return (
		<span className="flex items-center gap-2">
			<Link
				to="/instance-admin/operations/$operationId"
				params={{ operationId: row.id }}
				className="font-medium text-foreground hover:underline"
			>
				{row.name}
			</Link>
			{row.operationType === 'TRAINING' && <OperationTypeBadge type={row.operationType} />}
		</span>
	)
}

// The logo is decorative: the name next to it is what is read. A dissolved owner leaves « — ».
export function OwningOrganizationCell({ row }: { row: Row }) {
	if (!row.owningOrganizationName) return '—'
	return (
		<span className="flex min-w-0 items-center gap-2">
			<span aria-hidden className="flex shrink-0">
				<OrganizationAvatar
					tag={row.owningOrganizationTag ?? row.owningOrganizationName}
					logoUrl={row.owningOrganizationLogoUrl}
					size="sm"
				/>
			</span>
			<span className="truncate">{row.owningOrganizationName}</span>
		</span>
	)
}

// « Moyens à jour » only means something while the Operation is open.
export function FreshAssetsCell({ row }: { row: Row }) {
	const { t } = useTranslation()
	if (row.totalAssets === null || row.freshAssets === null) {
		return (
			<span className="text-muted-foreground">{t('instanceAdmin.freshAssets.notApplicable')}</span>
		)
	}
	return <FreshAssetsBar fresh={row.freshAssets} total={row.totalAssets} />
}
