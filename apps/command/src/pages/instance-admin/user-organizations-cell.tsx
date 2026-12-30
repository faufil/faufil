import { useTranslation } from 'react-i18next'

import { OrganizationAvatar } from '@/components/organization-avatar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { RouterOutputs } from '@/lib/trpc'

import { OrganizationLabel } from './organization-label'

type UserRow = RouterOutputs['instanceAdmin']['listUsers']['rows'][number]
const key = 'instanceAdmin.users'

// The « Organisations » column of the Utilisateurs list. One or two: each one side by side,
// wrapping when space runs out. From three: their number, and their logo and name on hover or
// keyboard focus. The server sends the first ten; the list then says how many are left.
export function UserOrganizations({
	user,
}: {
	user: Pick<UserRow, 'organizationCount' | 'organizations'>
}) {
	const { t } = useTranslation()
	const { organizationCount: count, organizations } = user
	if (count === 0) {
		return <span className="text-muted-foreground">{t(`${key}.noOrganization`)}</span>
	}
	if (count <= 2) {
		return (
			<ul className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
				{organizations.map((organization) => (
					<li key={organization.id} className="flex min-w-0 max-w-56">
						<OrganizationLabel organization={organization} />
					</li>
				))}
			</ul>
		)
	}
	const rest = count - organizations.length
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					className="w-fit cursor-default whitespace-nowrap rounded-sm underline decoration-dotted underline-offset-4"
				>
					{t(`${key}.organizationCount`, { count })}
				</button>
			</TooltipTrigger>
			<TooltipContent side="bottom" align="start" className="px-3 py-2">
				<ul className="flex flex-col gap-1.5 text-sm">
					{organizations.map((organization) => (
						<li key={organization.id} className="flex min-w-0 max-w-72 items-center gap-2">
							<span aria-hidden className="flex shrink-0">
								<OrganizationAvatar
									tag={organization.tag}
									logoUrl={organization.logoUrl}
									size="sm"
								/>
							</span>
							<span className="truncate">{organization.name}</span>
						</li>
					))}
					{rest > 0 && (
						<li className="opacity-75">{t(`${key}.moreOrganizations`, { count: rest })}</li>
					)}
				</ul>
			</TooltipContent>
		</Tooltip>
	)
}
