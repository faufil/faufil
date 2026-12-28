import { Link } from '@tanstack/react-router'
import { Boxes, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { OperationMeta } from '@/components/operation-meta'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import type { RouterOutputs } from '@/lib/trpc'

// Structural shape shared by operation.list and operationMember.listMine's
// `.operation` field (see attachOperationStats server-side) — organizations.list
// and my-operations render the same card from either source.
export type OperationSummary = RouterOutputs['operation']['list'][number]

interface OperationCardProps {
	operation: OperationSummary
	roleBadge?: ReactNode
	footer?: ReactNode
}

export function OperationCard({ operation, roleBadge, footer }: OperationCardProps) {
	const { t, i18n } = useTranslation()
	const createdAt = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
		new Date(operation.createdAt),
	)

	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<Link
						to="/operations/$operationId"
						params={{ operationId: operation.id }}
						className="hover:underline"
					>
						{operation.name}
					</Link>
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				<div className="flex flex-wrap items-center gap-1.5">
					<OperationMeta status={operation.status} type={operation.type} />
					{roleBadge}
				</div>
				{operation.organizations.length > 0 && (
					<div className="flex flex-col gap-1">
						{operation.organizations.map((org) => (
							<div key={org.id} className="flex items-center gap-1.5 text-sm text-muted-foreground">
								{org.logoUrl ? (
									<img
										src={org.logoUrl}
										alt=""
										className="size-4 shrink-0 rounded-sm border border-border object-cover"
									/>
								) : (
									<span className="size-4 shrink-0 rounded-sm bg-muted" />
								)}
								<span className={org.isOwner ? 'font-medium text-foreground' : undefined}>
									{org.name}
								</span>
							</div>
						))}
					</div>
				)}
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
					<span>{t('operations.createdAt', { date: createdAt })}</span>
					<span className="flex items-center gap-1">
						<Boxes className="size-3.5" />
						{t('operations.assetCount', { count: operation.assetCount })}
					</span>
					<span className="flex items-center gap-1">
						<Users className="size-3.5" />
						{t('operations.memberCount', { count: operation.memberCount })}
					</span>
				</div>
			</CardContent>
			{footer && <CardFooter className="flex items-center justify-between">{footer}</CardFooter>}
		</Card>
	)
}
