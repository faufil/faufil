import { Link } from '@tanstack/react-router'

import { OrganizationAvatar } from '@/components/organization-avatar'
import { cn } from '@/lib/utils'

interface LabelledOrganization {
	id: string
	name: string
	tag: string
	logoUrl: string | null
}

// An Organisation's logo, then its name linking to its fiche. The logo is decorative: the name
// is what is read. A long name is cut, its full text is in the link's tooltip.
export function OrganizationLabel({
	organization,
	className,
}: {
	organization: LabelledOrganization
	className?: string
}) {
	return (
		<span className={cn('flex min-w-0 items-center gap-2', className)}>
			<span aria-hidden className="flex shrink-0">
				<OrganizationAvatar tag={organization.tag} logoUrl={organization.logoUrl} size="sm" />
			</span>
			<Link
				to="/instance-admin/organizations/$organizationId"
				params={{ organizationId: organization.id }}
				title={organization.name}
				className="truncate text-foreground hover:underline"
			>
				{organization.name}
			</Link>
		</span>
	)
}
