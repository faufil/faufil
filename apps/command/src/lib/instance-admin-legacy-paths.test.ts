import { describe, expect, it } from 'vitest'

import { LEGACY_PATHS, legacyRedirectHref } from './instance-admin-legacy-paths'
import { NAV_STRUCTURE, isTabActive } from './instance-admin-nav'

describe('LEGACY_PATHS', () => {
	it('sends every old address to a path some sub-tab owns', () => {
		const owned = (path: string) => NAV_STRUCTURE.some((entry) => isTabActive(entry, path))
		for (const target of Object.values(LEGACY_PATHS)) {
			expect(owned(target.split('?')[0] ?? target)).toBe(true)
		}
	})
})

describe('legacyRedirectHref', () => {
	it('moves an old address and keeps its search string', () => {
		expect(legacyRedirectHref('/instance-admin/org-invites?create=true')).toBe(
			'/instance-admin/organizations/invitations?create=true',
		)
		expect(legacyRedirectHref('/instance-admin/data-purge/')).toBe('/instance-admin/server/data')
		expect(legacyRedirectHref('/instance-admin/feedback?open=f1#x')).toBe(
			'/instance-admin/journal/feedback?open=f1#x',
		)
	})

	it('joins a search kept from the old address to the new one', () => {
		expect(legacyRedirectHref('/instance-admin/managers')).toBe(
			'/instance-admin/users?view=managers',
		)
		expect(legacyRedirectHref('/instance-admin/managers?x=1')).toBe(
			'/instance-admin/users?view=managers&x=1',
		)
	})

	it('leaves any other path alone', () => {
		expect(legacyRedirectHref('/instance-admin/users')).toBeUndefined()
		expect(legacyRedirectHref('/instance-admin/org-invites-x')).toBeUndefined()
	})
})
