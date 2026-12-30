import {
	Activity,
	AppWindow,
	Bot,
	Building2,
	Database,
	KeyRound,
	LayoutGrid,
	List,
	type LucideIcon,
	Mail,
	Map as MapIcon,
	MessageSquare,
	ShieldCheck,
	Smartphone,
	Users,
} from 'lucide-react'

// Counts an entry can show at its right. Each comes from a query the menu runs
// (use-instance-admin-nav-counts.ts).
export type NavCountKey =
	| 'organizations'
	| 'invitations'
	| 'users'
	| 'operations'
	| 'feedback'
	| 'agents'
	| 'applications'
	| 'apiKeys'

export type NavEntryDef = {
	to: string
	labelKey: string
	icon: LucideIcon
	countKey?: NavCountKey
}

export type NavGroupDef = { key: string; titleKey?: string; entries: readonly NavEntryDef[] }

// The left menu, group by group. The addresses predate the menu and keep their
// old nesting (Invitations under organizations/, Retours under journal/), so the
// active entry is the longest matching one (`activeNavEntry`).
export const NAV_GROUPS: readonly NavGroupDef[] = [
	{
		key: 'main',
		entries: [{ to: '/instance-admin', labelKey: 'instanceAdmin.nav.overview', icon: LayoutGrid }],
	},
	{
		key: 'accounts',
		titleKey: 'instanceAdmin.nav.accounts',
		entries: [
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
			{
				to: '/instance-admin/users',
				labelKey: 'instanceAdmin.nav.users',
				icon: Users,
				countKey: 'users',
			},
		],
	},
	{
		key: 'activity',
		titleKey: 'instanceAdmin.nav.activity',
		entries: [
			{
				to: '/instance-admin/operations',
				labelKey: 'instanceAdmin.nav.operations',
				icon: MapIcon,
				countKey: 'operations',
			},
			{
				to: '/instance-admin/field-supervision',
				labelKey: 'instanceAdmin.nav.field',
				icon: Smartphone,
			},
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
		titleKey: 'instanceAdmin.nav.access',
		entries: [
			{
				to: '/instance-admin/access/agents',
				labelKey: 'instanceAdmin.nav.agents',
				icon: Bot,
				countKey: 'agents',
			},
			{
				to: '/instance-admin/access/applications',
				labelKey: 'instanceAdmin.nav.applications',
				icon: AppWindow,
				countKey: 'applications',
			},
			{
				to: '/instance-admin/access/api-keys',
				labelKey: 'instanceAdmin.nav.apiKeys',
				icon: KeyRound,
				countKey: 'apiKeys',
			},
		],
	},
	{
		key: 'server',
		titleKey: 'instanceAdmin.nav.server',
		entries: [
			{ to: '/instance-admin/server', labelKey: 'instanceAdmin.nav.health', icon: Activity },
			{ to: '/instance-admin/server/data', labelKey: 'instanceAdmin.nav.data', icon: Database },
		],
	},
]

export const NAV_ENTRIES: readonly NavEntryDef[] = NAV_GROUPS.flatMap((group) => group.entries)

// `/instance-admin` itself is a prefix of every other route here, so it needs
// an exact match; every other entry also matches the detail pages nested under it.
export function isNavPathActive(pathname: string, to: string): boolean {
	if (to === '/instance-admin') {
		return pathname === '/instance-admin' || pathname === '/instance-admin/'
	}
	return pathname === to || pathname.startsWith(`${to}/`)
}

// The longest matching entry wins: `/instance-admin/organizations/invitations`
// matches both Organisations and Invitations, `/instance-admin/organizations/<id>`
// only Organisations.
export function activeNavEntry(pathname: string): NavEntryDef | undefined {
	let best: NavEntryDef | undefined
	for (const entry of NAV_ENTRIES) {
		if (isNavPathActive(pathname, entry.to) && (!best || entry.to.length > best.to.length)) {
			best = entry
		}
	}
	return best
}
