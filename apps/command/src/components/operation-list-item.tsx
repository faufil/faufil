import type { OperationStatus } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { Boxes, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { OperationSummary } from '@/components/operation-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { WithSeparator } from '@/components/with-separator'
import { cn } from '@/lib/utils'

const STATUS_DOT_CLASSES: Record<OperationStatus, string> = {
	PREPARING: 'bg-warning',
	ACTIVE: 'bg-primary',
	CLOSED: 'bg-muted-foreground',
}

interface OperationListItemProps {
	operation: OperationSummary
	roleBadge?: ReactNode
	actions?: ReactNode
}

// Compact list row replacing the OperationCard grid on My operations, per the "App PC" Claude Design project's
// OperationListItem.
export function OperationListItem({ operation, roleBadge, actions }: OperationListItemProps) {
	const { t, i18n } = useTranslation()
	const updatedAt = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
		new Date(operation.updatedAt),
	)
	const isClosed = operation.status === 'CLOSED'

	return (
		<div
			className={cn(
				'flex items-center justify-between gap-4 rounded-xl px-5 py-4 ring-1 ring-foreground/10',
				isClosed ? 'bg-muted' : 'bg-card',
			)}
		>
			<div className="flex min-w-0 flex-col gap-1">
				<div className="flex items-center gap-2">
					<Link
						to="/operations/$operationId"
						params={{ operationId: operation.id }}
						className="truncate text-sm font-medium hover:underline"
					>
						{operation.name}
					</Link>
					{operation.type === 'TRAINING' && (
						<Badge variant="warning">{t('operations.typeTraining')}</Badge>
					)}
					{roleBadge}
				</div>
				<div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
					<WithSeparator>{t('operations.updatedAt', { date: updatedAt })}</WithSeparator>
					<WithSeparator>
						<span className="flex items-center gap-1.5">
							<span
								className={cn('size-2 shrink-0 rounded-full', STATUS_DOT_CLASSES[operation.status])}
							/>
							{t(`operations.status.${operation.status}`)}
						</span>
					</WithSeparator>
					{/* The aria-label already named these for screen readers, but a
					   sighted mouse user had no way to tell "Moyens" from "membres" behind
					   a bare icon+number without hovering something. */}
					<WithSeparator>
						<Tooltip>
							<TooltipTrigger asChild>
								<span
									className="flex items-center gap-1"
									aria-label={t('operations.assetCount', { count: operation.assetCount })}
								>
									<Boxes className="size-3.5" />
									{operation.assetCount}
								</span>
							</TooltipTrigger>
							<TooltipContent>
								{t('operations.assetCount', { count: operation.assetCount })}
							</TooltipContent>
						</Tooltip>
					</WithSeparator>
					<Tooltip>
						<TooltipTrigger asChild>
							<span
								className="flex items-center gap-1"
								aria-label={t('operations.memberCount', { count: operation.memberCount })}
							>
								<Users className="size-3.5" />
								{operation.memberCount}
							</span>
						</TooltipTrigger>
						<TooltipContent>
							{t('operations.memberCount', { count: operation.memberCount })}
						</TooltipContent>
					</Tooltip>
				</div>
			</div>
			<div className="flex shrink-0 items-center gap-1">
				{actions}
				<Button variant="ghost" size="sm" asChild>
					<Link to="/operations/$operationId" params={{ operationId: operation.id }}>
						{t('operations.viewDetail')}
					</Link>
				</Button>
			</div>
		</div>
	)
}
