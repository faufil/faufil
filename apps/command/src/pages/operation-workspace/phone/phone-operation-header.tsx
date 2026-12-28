import { Link } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OPERATION_STATUS_CLASSES } from '@/components/operation-meta'
import { OperationPlannedEnd } from '@/components/operation-planned-end'
import { OperationRoleBadge } from '@/components/operation-role-badge'
import { OperationStatusMenu } from '@/components/operation-status-menu'
import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useHasPageLabel } from '@/lib/document-title'

import { OperationHeader } from '../operation-header'
import type { useProvideOperationWorkspace } from '../workspace-context'
import { PhoneAlertsButton } from './phone-alerts-button'
import { HEADER_BUTTON_CLASS, PhoneSearchButton } from './phone-map-search'

type Workspace = ReturnType<typeof useProvideOperationWorkspace>

function BackLink({ organizationId }: { organizationId: string | null | undefined }) {
	const { t } = useTranslation()
	const className = HEADER_BUTTON_CLASS
	const icon = <ChevronLeft className="size-6" aria-hidden="true" />
	const label = t('workspace.phone.backToOperations')
	return organizationId ? (
		<Link
			to="/organizations/$organizationId/operations"
			params={{ organizationId }}
			aria-label={label}
			className={className}
		>
			{icon}
		</Link>
	) : (
		<Link to="/" aria-label={label} className={className}>
			{icon}
		</Link>
	)
}

// The phone's one header line: back to the Operations, the name, the status and
// counts, the map search, the Alertes. The status opens the desktop header's status menu,
// planned end and role.
export function PhoneOperationHeader({
	ws,
	operation,
}: {
	ws: Workspace
	operation: NonNullable<Workspace['operation']>
}) {
	const { t } = useTranslation()
	const hasPageLabel = useHasPageLabel()
	const Title = hasPageLabel ? 'p' : 'h1'
	const counts = [
		t('workspace.phone.assetCount', { count: ws.assets?.length ?? 0 }),
		t('workspace.phone.personCount', { count: ws.members?.length ?? 0 }),
	].join(' · ')

	return (
		<header className="flex min-h-14 shrink-0 items-center gap-1 border-b bg-background pr-2">
			<BackLink organizationId={operation.owningOrganizationId} />
			<div className="min-w-0 flex-1 py-1">
				<Title className="truncate font-heading font-semibold text-base leading-tight">
					{operation.name}
				</Title>
				<Popover>
					<PopoverTrigger asChild>
						<button
							type="button"
							aria-label={t('workspace.phone.statusDetails')}
							className="flex min-h-6 max-w-full items-center gap-1 truncate text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
						>
							<Badge className={OPERATION_STATUS_CLASSES[operation.status]}>
								{t(`operations.status.${operation.status}`)}
							</Badge>
							<span className="truncate text-muted-foreground">{counts}</span>
						</button>
					</PopoverTrigger>
					<PopoverContent align="start" className="flex w-auto flex-col items-start gap-3">
						<OperationStatusMenu
							operationId={ws.operationId}
							status={operation.status}
							type={operation.type}
							canChange={ws.isOperationAdmin && !ws.readOnly}
						/>
						<OperationPlannedEnd operation={operation} />
						<OperationRoleBadge role={ws.myMembership?.role} />
					</PopoverContent>
				</Popover>
			</div>
			<PhoneSearchButton />
			<PhoneAlertsButton ws={ws} />
		</header>
	)
}

/** The desktop header from 768 px up, the phone's line below. Here so the page keeps its size. */
export function OperationShellHeader({
	compact,
	...props
}: { compact: boolean } & Parameters<typeof PhoneOperationHeader>[0]) {
	return compact ? <PhoneOperationHeader {...props} /> : <OperationHeader {...props} />
}
