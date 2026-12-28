import { useTranslation } from 'react-i18next'

import { OperationPlannedEnd } from '@/components/operation-planned-end'
import { OperationRoleBadge } from '@/components/operation-role-badge'
import { OperationStatusMenu } from '@/components/operation-status-menu'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { useHasPageLabel } from '@/lib/document-title'

import { AlertsHistoryButton } from './alerts-history-button'
import { OwnerOrganizationCrumb } from './owner-organization-crumb'
import type { useProvideOperationWorkspace } from './workspace-context'

type Workspace = ReturnType<typeof useProvideOperationWorkspace>

interface OperationHeaderProps {
	ws: Workspace
	operation: NonNullable<Workspace['operation']>
}

// The Operation shell's top line: where one is, then the Alertes, status and role.
export function OperationHeader({ ws, operation }: OperationHeaderProps) {
	const { t } = useTranslation()
	const { operationId, organization, myMembership } = ws
	const hasPageLabel = useHasPageLabel()

	return (
		<header className="flex h-14 shrink-0 items-center justify-between border-b bg-background px-4">
			<Breadcrumb>
				<BreadcrumbList>
					<BreadcrumbItem>
						<BreadcrumbLink to="/">{t('organizations.title')}</BreadcrumbLink>
					</BreadcrumbItem>
					{operation.owningOrganizationId && (
						<OwnerOrganizationCrumb
							organizationId={operation.owningOrganizationId}
							organization={organization}
						/>
					)}
					<BreadcrumbSeparator />
					<BreadcrumbItem>
						{/* The Operation's name is the h1 unless the page has its own. */}
						{hasPageLabel ? (
							<BreadcrumbPage>{operation.name}</BreadcrumbPage>
						) : (
							<BreadcrumbPage asChild>
								<h1>{operation.name}</h1>
							</BreadcrumbPage>
						)}
					</BreadcrumbItem>
				</BreadcrumbList>
			</Breadcrumb>
			<div className="flex items-center gap-3">
				<AlertsHistoryButton
					operationId={operationId}
					enabled={ws.canManageOps && !ws.isReadOnlyViewer}
					assets={ws.assets ?? []}
					members={ws.members ?? []}
					onShowOnMap={ws.showOnMap}
				/>
				<OperationStatusMenu
					operationId={operationId}
					status={operation.status}
					type={operation.type}
					canChange={ws.isOperationAdmin && !ws.readOnly}
				/>
				<OperationPlannedEnd operation={operation} />
				<OperationRoleBadge role={myMembership?.role} />
				<span className="h-4 w-px bg-border" />
				<span className="text-sm text-muted-foreground">{ws.userEmail}</span>
			</div>
		</header>
	)
}
