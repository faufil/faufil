import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { FreshAssetsBar } from '@/components/fresh-assets-bar'
import type { RouterOutputs } from '@/lib/trpc'

import { OperationStatusBadge, OperationTypeBadge, formatAgo } from './admin-pills'
import { TableTitle } from './organization-fiche-tables'

type Operation = NonNullable<
	RouterOutputs['instanceAdmin']['getOrganization']
>['operations'][number]

// The Operations an Organisation owns, on its fiche. Only a training Operation carries a badge,
// and « Moyens à jour » only means something while the Operation is open.
export function OwnedOperationsTable({ operations }: { operations: Operation[] }) {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.detail'
	return (
		<section className="flex flex-col gap-2">
			<TableTitle title={t(`${key}.operations`)} count={operations.length} />
			<DataTable
				rows={operations}
				rowKey={(operation) => operation.id}
				empty={t(`${key}.noOperations`)}
				columns={[
					{
						key: 'name',
						header: t(`${key}.operationColumns.name`),
						cell: (operation) => (
							<span className="flex items-center gap-2">
								<Link
									to="/instance-admin/operations/$operationId"
									params={{ operationId: operation.id }}
									className="font-medium text-foreground hover:underline"
								>
									{operation.name}
								</Link>
								{operation.operationType === 'TRAINING' && (
									<OperationTypeBadge type={operation.operationType} />
								)}
							</span>
						),
					},
					{
						key: 'status',
						header: t(`${key}.operationColumns.status`),
						cell: (operation) => <OperationStatusBadge status={operation.status} />,
					},
					{
						key: 'members',
						header: t(`${key}.operationColumns.members`),
						kind: 'number',
						cell: (operation) => operation.memberCount,
					},
					{
						key: 'freshAssets',
						header: t('instanceAdmin.operations.columns.freshAssets'),
						cell: (operation) =>
							operation.totalAssets === null || operation.freshAssets === null ? (
								<span className="text-muted-foreground">
									{t('instanceAdmin.freshAssets.notApplicable')}
								</span>
							) : (
								<FreshAssetsBar fresh={operation.freshAssets} total={operation.totalAssets} />
							),
					},
					{
						key: 'lastActivity',
						header: t(`${key}.operationColumns.lastActivity`),
						kind: 'number',
						cell: (operation) => formatAgo(t, operation.lastActivityAt),
					},
				]}
			/>
		</section>
	)
}
