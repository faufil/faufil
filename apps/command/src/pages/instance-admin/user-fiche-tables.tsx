import { Link } from '@tanstack/react-router'
import { Smartphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { Card, CardContent } from '@/components/ui/card'
import type { RouterOutputs } from '@/lib/trpc'

import { OperationStatusBadge, formatAgo } from './admin-pills'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getUser']>
const key = 'instanceAdmin.users.detail'

// (mockup admin-07) — the parts of a user's fiche: their Organisations and
// Operations with the role held in each, and their devices.
function TableTitle({ title, count }: { title: string; count: number }) {
	return (
		<h3 className="flex items-baseline gap-2 font-semibold">
			{title}
			<span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span>
		</h3>
	)
}

export function OrganizationsTable({ organizations }: { organizations: Detail['organizations'] }) {
	const { t } = useTranslation()
	return (
		<section className="flex flex-col gap-2">
			<TableTitle title={t(`${key}.organizations`)} count={organizations.length} />
			<DataTable
				rows={organizations}
				rowKey={(organization) => organization.id}
				empty={t(`${key}.noOrganizations`)}
				columns={[
					{
						key: 'name',
						header: t(`${key}.organizationColumns.name`),
						cell: (organization) => (
							<Link
								to="/instance-admin/organizations/$organizationId"
								params={{ organizationId: organization.id }}
								className="text-foreground hover:underline"
							>
								{organization.name}
							</Link>
						),
					},
					{
						key: 'role',
						header: t(`${key}.organizationColumns.role`),
						cell: (organization) => t(`common.role.${organization.role}`),
					},
				]}
			/>
		</section>
	)
}

export function OperationsTable({ operations }: { operations: Detail['operations'] }) {
	const { t } = useTranslation()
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
							<Link
								to="/instance-admin/operations/$operationId"
								params={{ operationId: operation.id }}
								className="text-foreground hover:underline"
							>
								{operation.name}
							</Link>
						),
					},
					{
						key: 'role',
						header: t(`${key}.operationColumns.role`),
						cell: (operation) => t(`common.role.${operation.role}`),
					},
					{
						key: 'status',
						header: t(`${key}.operationColumns.status`),
						cell: (operation) => <OperationStatusBadge status={operation.status} />,
					},
				]}
			/>
		</section>
	)
}

export function DevicesCard({ devices }: { devices: Detail['devices'] }) {
	const { t } = useTranslation()
	return (
		<Card>
			<CardContent className="flex flex-col gap-3">
				<h3 className="border-b pb-3 font-semibold">{t(`${key}.devices`)}</h3>
				{devices.length === 0 ? (
					<p className="text-sm text-muted-foreground">{t(`${key}.noDevices`)}</p>
				) : (
					<ul className="flex flex-col gap-3">
						{devices.map((device) => (
							<li key={device.id} className="flex items-start gap-3">
								<Smartphone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
								<span className="flex min-w-0 flex-col">
									<span className="text-sm font-medium">
										{[device.deviceModel, device.osVersion].filter(Boolean).join(', ') ||
											device.platform}
									</span>
									<span className="text-xs text-muted-foreground">
										{[
											device.appVersion ?? t(`${key}.deviceUnknownVersion`),
											t(`${key}.deviceLastSeen`, { age: formatAgo(t, device.lastSeenAt) }),
										].join(' · ')}
									</span>
								</span>
							</li>
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	)
}
