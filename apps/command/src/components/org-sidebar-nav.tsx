import { useQuery } from '@tanstack/react-query'
import { Building2, Home, RadioTower, SlidersHorizontal, UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OrgConsumptionNavEntry } from '@/components/org-nav-consumption'
import { NavEntry, NavGroup, ROOT } from '@/components/org-nav-entry'
import { OrgModelsNavGroup } from '@/components/org-nav-models'
import { OrgSwitcher } from '@/components/org-switcher'
import { Badge } from '@/components/ui/badge'
import { WhatsNewCard } from '@/components/whats-new/whats-new-card'
import { useOrganizationActivity } from '@/hooks/use-organization-counts'
import { useTRPC } from '@/lib/trpc'

interface OrgSidebarNavProps {
	organization: Parameters<typeof OrgSwitcher>[0]['organization']
}

// The grouped Organization menu (design-refs/1602, org-00 and org-01).
export function OrgSidebarNav({ organization }: OrgSidebarNavProps) {
	const { t } = useTranslation()
	return (
		<nav
			aria-label={t('organizationWorkspace.nav.label')}
			className="flex w-[248px] shrink-0 flex-col overflow-y-auto border-r bg-sidebar p-2.5"
		>
			<OrgSwitcher organization={organization} />
			<OrgNavEntries organization={organization} />
			<WhatsNewCard />
		</nav>
	)
}

// The entries under the switcher: the sidebar on a desktop, the menu page on a phone.
export function OrgNavEntries({ organization }: OrgSidebarNavProps) {
	const { t } = useTranslation()
	// "Balises" is work in progress, hidden without the flag.
	const trpc = useTRPC()
	const { data: experimental } = useQuery(trpc.instanceAdmin.amExperimental.queryOptions())
	const organizationId = organization.id
	const { operationCount, peopleCount } = useOrganizationActivity(organizationId)
	const entry = { organizationId }

	return (
		<>
			<div className="mt-2 flex flex-col">
				<NavEntry
					{...entry}
					to={`${ROOT}/operations`}
					icon={Home}
					label={t('organizationWorkspace.nav.operations')}
					trailing={operationCount}
				/>
			</div>

			<NavGroup title={t('organizationWorkspace.groups.people')}>
				<NavEntry
					{...entry}
					to={`${ROOT}/people`}
					icon={UserPlus}
					label={t('organizationWorkspace.nav.people')}
					trailing={peopleCount}
				/>
			</NavGroup>

			<OrgModelsNavGroup {...entry} />

			{experimental?.experimental && (
				<NavGroup title={t('organizationWorkspace.groups.hardware')}>
					<NavEntry
						{...entry}
						to={`${ROOT}/hardware/trackers`}
						icon={RadioTower}
						label={t('organizationWorkspace.nav.trackers')}
						trailing={
							<Badge variant="secondary" className="bg-muted text-muted-foreground">
								{t('organizationWorkspace.experimental')}
							</Badge>
						}
					/>
				</NavGroup>
			)}

			<NavGroup title={t('organizationWorkspace.groups.organization')}>
				<NavEntry
					{...entry}
					to={`${ROOT}/identity`}
					icon={Building2}
					label={t('organizationWorkspace.nav.identity')}
				/>
				<OrgConsumptionNavEntry {...entry} myRole={organization.myRole} />
				<NavEntry
					{...entry}
					to={`${ROOT}/policies`}
					icon={SlidersHorizontal}
					label={t('organizationWorkspace.nav.settings')}
				/>
			</NavGroup>
		</>
	)
}
