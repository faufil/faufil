import type { OrganizationHealth, OrganizationHealthState } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { OrganizationAvatar } from '@/components/organization-avatar'
import { ParticipantStack } from '@/components/participant-stack'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import type { AdoptionOrganization } from './organization-menu'

// One dot color per health tier. The text next to it says the state, so the color is never
// the only way to read it.
const HEALTH_DOT_CLASS: Record<OrganizationHealth, string> = {
	bad: 'bg-destructive',
	warn: 'bg-warning',
	ok: 'bg-primary',
}

// The state of an Organisation, its rule in a tooltip.
export function OrganizationState({
	health,
	state,
}: {
	health: OrganizationHealth
	state: OrganizationHealthState
}) {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.adoption'
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					className="flex w-fit cursor-default items-center gap-2 whitespace-nowrap rounded-sm text-left"
				>
					<span
						aria-hidden
						className={cn('size-2 shrink-0 rounded-full', HEALTH_DOT_CLASS[health])}
					/>
					{t(`${key}.health.${state}`)}
				</button>
			</TooltipTrigger>
			<TooltipContent>{t(`${key}.healthRule.${state}`)}</TooltipContent>
		</Tooltip>
	)
}

// The logo is decorative: the name next to it is what is read. A long name is cut, so it never
// widens the page; its full text is in the tooltip of the link.
export function OrganizationNameCell({ organization }: { organization: AdoptionOrganization }) {
	return (
		<span className="flex items-center gap-3">
			<span aria-hidden className="flex shrink-0">
				<OrganizationAvatar tag={organization.tag} logoUrl={organization.logoUrl} />
			</span>
			<span className="flex min-w-0 max-w-64 flex-col">
				<Link
					to="/instance-admin/organizations/$organizationId"
					params={{ organizationId: organization.id }}
					className="truncate font-medium text-foreground hover:underline"
					title={organization.name}
				>
					{organization.name}
				</Link>
				<span className="truncate text-xs text-muted-foreground">{organization.tag}</span>
			</span>
		</span>
	)
}

// A few faces and the number of members, Agents included in the number only.
export function OrganizationMembersCell({ organization }: { organization: AdoptionOrganization }) {
	const { t } = useTranslation()
	const count = organization.memberCount
	return (
		<ParticipantStack
			people={organization.members}
			total={count}
			label={t('instanceAdmin.organizations.adoption.memberCount', { count })}
		/>
	)
}
