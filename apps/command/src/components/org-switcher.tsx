import type { OrganizationRole } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, ChevronsUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OrganizationAvatar } from '@/components/organization-avatar'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTRPC } from '@/lib/trpc'

interface OrgSwitcherProps {
	organization: {
		id: string
		name: string
		tag: string
		logoUrl?: string | null
		myRole?: OrganizationRole | null
	}
}

// Header of the Organization menu: which Organization this is, the
// caller's role in it and, with more than one, the way to another.
export function OrgSwitcher({ organization }: OrgSwitcherProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: organizations } = useQuery(trpc.organization.list.queryOptions())
	const canSwitch = (organizations?.length ?? 0) > 1
	const role = organization.myRole ? t(`common.role.${organization.myRole}`) : null

	const identity = (
		<>
			<OrganizationAvatar tag={organization.tag} logoUrl={organization.logoUrl} />
			<span className="flex min-w-0 flex-1 flex-col text-left">
				<span className="truncate text-sm font-semibold">{organization.name}</span>
				<span className="truncate text-xs text-muted-foreground">
					{[role, canSwitch ? t('organizationWorkspace.switch') : null].filter(Boolean).join(' · ')}
				</span>
			</span>
		</>
	)
	const box = 'flex w-full items-center gap-2.5 rounded-lg border border-border bg-card p-2.5'

	if (!canSwitch) return <div className={box}>{identity}</div>

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className={`${box} outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50`}
			>
				{identity}
				<ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-56">
				{organizations?.map((other) => (
					<DropdownMenuItem key={other.id} asChild>
						<Link
							to="/organizations/$organizationId/operations"
							params={{ organizationId: other.id }}
						>
							<OrganizationAvatar tag={other.tag} logoUrl={other.logoUrl} size="sm" />
							<span className="truncate">{other.name}</span>
							{other.id === organization.id && <Check className="ml-auto" />}
						</Link>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
