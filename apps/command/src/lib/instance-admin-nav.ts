import {
	Activity,
	AppWindow,
	Bot,
	Building2,
	Database,
	KeyRound,
	List,
	type LucideIcon,
	Mail,
	MessageSquare,
	ShieldCheck,
} from 'lucide-react'

// Counts a sub-tab can show next to its label. Each comes from a query the
// layout already knows how to run (use-instance-admin-nav-counts.ts).
export type NavCountKey = 'organizations' | 'invitations' | 'feedback'

type SubTab = {
	to: string
	labelKey: string
	icon?: LucideIcon
	countKey?: NavCountKey
}

// Eight top tabs, then (only when a tab has more
// than one entry) a row of pill sub-tabs with an icon and, when there is one, a
// count. Each top tab's link target is its first sub-tab. Every sub-tab of a
// multi-entry tab lives under the first one's path prefix or its own, so the
// active sub-tab is the longest matching prefix (`activeSubTab`).
export const NAV_STRUCTURE = [
	{
		key: 'overview',
		labelKey: 'instanceAdmin.nav.overview',
		subTabs: [{ to: '/instance-admin', labelKey: 'instanceAdmin.nav.overview' }],
	},
	{
		key: 'organizations',
		labelKey: 'instanceAdmin.nav.organizations',
		subTabs: [
			{
				to: '/instance-admin/organizations',
				labelKey: 'instanceAdmin.nav.organizations',
				icon: Building2,
				countKey: 'organizations',
			},
			{
				to: '/instance-admin/organizations/invitations',
				labelKey: 'instanceAdmin.nav.invitations',
				icon: Mail,
				countKey: 'invitations',
			},
		],
	},
	{
		key: 'operations',
		labelKey: 'instanceAdmin.nav.operations',
		subTabs: [{ to: '/instance-admin/operations', labelKey: 'instanceAdmin.nav.operations' }],
	},
	{
		key: 'users',
		labelKey: 'instanceAdmin.nav.users',
		subTabs: [{ to: '/instance-admin/users', labelKey: 'instanceAdmin.nav.users' }],
	},
	{
		key: 'field',
		labelKey: 'instanceAdmin.nav.field',
		subTabs: [{ to: '/instance-admin/field-supervision', labelKey: 'instanceAdmin.nav.field' }],
	},
	{
		key: 'journal',
		labelKey: 'instanceAdmin.nav.journal',
		subTabs: [
			{
				to: '/instance-admin/journal/feedback',
				labelKey: 'instanceAdmin.nav.feedback',
				icon: MessageSquare,
				countKey: 'feedback',
			},
			{ to: '/instance-admin/journal/actions', labelKey: 'instanceAdmin.nav.actions', icon: List },
			{
				to: '/instance-admin/journal/registry',
				labelKey: 'instanceAdmin.nav.registry',
				icon: ShieldCheck,
			},
		],
	},
	{
		key: 'access',
		labelKey: 'instanceAdmin.nav.access',
		subTabs: [
			{ to: '/instance-admin/access/agents', labelKey: 'instanceAdmin.nav.agents', icon: Bot },
			{
				to: '/instance-admin/access/applications',
				labelKey: 'instanceAdmin.nav.applications',
				icon: AppWindow,
			},
			{
				to: '/instance-admin/access/api-keys',
				labelKey: 'instanceAdmin.nav.apiKeys',
				icon: KeyRound,
			},
		],
	},
	{
		key: 'server',
		labelKey: 'instanceAdmin.nav.server',
		subTabs: [
			{ to: '/instance-admin/server', labelKey: 'instanceAdmin.nav.health', icon: Activity },
			{ to: '/instance-admin/server/data', labelKey: 'instanceAdmin.nav.data', icon: Database },
		],
	},
] as const satisfies readonly { key: string; labelKey: string; subTabs: readonly SubTab[] }[]

export type NavTab = (typeof NAV_STRUCTURE)[number]

// `/instance-admin` itself is a prefix of every other route here, so it needs
// an exact match; every other entry also matches the detail pages nested under it.
export function isNavPathActive(pathname: string, to: string): boolean {
	if (to === '/instance-admin') {
		return pathname === '/instance-admin' || pathname === '/instance-admin/'
	}
	return pathname === to || pathname.startsWith(`${to}/`)
}

// The longest matching sub-tab wins: `/instance-admin/organizations/invitations`
// matches both Organisations sub-tabs, `/instance-admin/organizations/<id>` only
// the first.
export function activeSubTab(tab: NavTab, pathname: string): NavTab['subTabs'][number] | undefined {
	let best: NavTab['subTabs'][number] | undefined
	for (const subTab of tab.subTabs) {
		if (isNavPathActive(pathname, subTab.to) && (!best || subTab.to.length > best.to.length)) {
			best = subTab
		}
	}
	return best
}

export function isTabActive(tab: NavTab, pathname: string): boolean {
	return activeSubTab(tab, pathname) !== undefined
}
