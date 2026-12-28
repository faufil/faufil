import type { OrganizationHealth } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { RouterOutputs } from '@/lib/trpc'

export type AdoptionOrganization =
	RouterOutputs['instanceAdmin']['listOrganizationAdoption'][number]

// One dot color per health tier (bad/warn/ok), on the Vue d'ensemble's
// Adoption card and the Organisations list.
export const HEALTH_DOT_CLASS: Record<OrganizationHealth, string> = {
	bad: 'bg-destructive',
	warn: 'bg-warning',
	ok: 'bg-primary',
}

// Deliberately a single entry: "Passer en formule payante",
// "Relancer l'administrateur", "Suspendre" and "Supprimer" are all differed to
// a separate decision: the platform role is granted no write yet.
export function OrganizationMenu({ organization }: { organization: AdoptionOrganization }) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t('instanceAdmin.organizations.adoption.menu.trigger', {
						name: organization.name,
					})}
				>
					<MoreHorizontal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-60">
				<DropdownMenuLabel>{organization.name}</DropdownMenuLabel>
				<DropdownMenuItem asChild>
					<Link
						to="/instance-admin/organizations/$organizationId"
						params={{ organizationId: organization.id }}
					>
						{t('instanceAdmin.organizations.adoption.menu.openFiche')}
					</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
