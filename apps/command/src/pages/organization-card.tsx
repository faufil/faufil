import type { OrganizationRole } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { OrganizationAvatar } from '@/components/organization-avatar'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useOrganizationActivity } from '@/hooks/use-organization-counts'
import { cn } from '@/lib/utils'

// Role and activity of one Organization (design-refs/1602, org-07).
export function OrganizationCard({
	organization,
}: {
	organization: {
		id: string
		name: string
		tag: string
		logoUrl?: string | null
		myRole: OrganizationRole
	}
}) {
	const { t } = useTranslation()
	const { operationCount, activeCount, peopleCount } = useOrganizationActivity(organization.id)

	return (
		<Card className="relative gap-3 p-4 transition-colors hover:bg-muted/40">
			<div className="flex items-center gap-3">
				<OrganizationAvatar tag={organization.tag} logoUrl={organization.logoUrl} size="lg" />
				<div className="flex min-w-0 flex-1 flex-col">
					<span className="truncate text-base font-semibold">{organization.name}</span>
					{operationCount !== undefined && peopleCount !== undefined && (
						<span className="text-xs text-muted-foreground">
							{t('organizationWorkspace.list.operations', { count: operationCount })} ·{' '}
							{t('organizationWorkspace.list.people', { count: peopleCount })}
						</span>
					)}
				</div>
				<Badge
					variant="secondary"
					className={cn(organization.myRole === 'ADMIN' && 'bg-primary/12 text-primary')}
				>
					{t(`common.role.${organization.myRole}`)}
				</Badge>
			</div>
			{activeCount !== undefined && (
				<p
					className={cn(
						'flex items-center gap-1.5 text-sm',
						activeCount > 0 ? 'text-blue-700 dark:text-blue-400' : 'text-muted-foreground',
					)}
				>
					{activeCount > 0 && (
						<span aria-hidden="true" className="size-2 rounded-full bg-blue-600" />
					)}
					{activeCount > 0
						? t('organizationWorkspace.list.active', { count: activeCount })
						: t('organizationWorkspace.list.noActive')}
				</p>
			)}
			{/* The whole card is the click target, title included. */}
			<Link
				to="/organizations/$organizationId"
				params={{ organizationId: organization.id }}
				aria-label={organization.name}
				className="absolute inset-0 z-10 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
			/>
		</Card>
	)
}
