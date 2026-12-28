// Old addresses (before the section was reorganised) and where they now live; none had detail pages.
export const LEGACY_PATHS = {
	'/instance-admin/org-invites': '/instance-admin/organizations/invitations',
	'/instance-admin/managers': '/instance-admin/users?view=managers',
	'/instance-admin/feedback': '/instance-admin/journal/feedback',
	'/instance-admin/recent-actions': '/instance-admin/journal/actions',
	'/instance-admin/audit-log': '/instance-admin/journal/registry',
	'/instance-admin/agents': '/instance-admin/access/agents',
	'/instance-admin/applications': '/instance-admin/access/applications',
	'/instance-admin/api-keys': '/instance-admin/access/api-keys',
	'/instance-admin/data-purge': '/instance-admin/server/data',
} as const

type LegacyPath = keyof typeof LEGACY_PATHS
export type LegacySegment = LegacyPath extends `/instance-admin/${infer S}` ? S : never

function isLegacyPath(path: string): path is LegacyPath {
	return Object.hasOwn(LEGACY_PATHS, path)
}

// Where an old address now lives, search string and hash kept (`?create=true` on
// the old invitations page still opens the dialog). `undefined` for any other path.
export function legacyRedirectHref(href: string): string | undefined {
	const match = /^([^?#]*?)\/?([?#].*)?$/.exec(href)
	const path = match?.[1]
	if (!path || !isLegacyPath(path)) return undefined
	const target: string = LEGACY_PATHS[path]
	const rest = match?.[2] ?? ''
	// A target with its own search (`?view=managers`) takes the old one after `&`.
	if (target.includes('?') && rest.startsWith('?')) return `${target}&${rest.slice(1)}`
	return `${target}${rest}`
}

// One route per old address, read from LEGACY_PATHS so the two never drift.
export const LEGACY_SEGMENTS = Object.keys(LEGACY_PATHS).map((path) =>
	path.replace('/instance-admin/', ''),
) as LegacySegment[]
