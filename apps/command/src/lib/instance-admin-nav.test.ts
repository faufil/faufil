import { describe, expect, it } from 'vitest'

import { NAV_STRUCTURE, activeSubTab, isNavPathActive, isTabActive } from './instance-admin-nav'

function tab(key: (typeof NAV_STRUCTURE)[number]['key']) {
	const found = NAV_STRUCTURE.find((entry) => entry.key === key)
	if (!found) throw new Error(`no tab ${key}`)
	return found
}

describe('isNavPathActive', () => {
	it('matches /instance-admin exactly, not as a prefix of every other route', () => {
		expect(isNavPathActive('/instance-admin', '/instance-admin')).toBe(true)
		expect(isNavPathActive('/instance-admin/', '/instance-admin')).toBe(true)
		expect(isNavPathActive('/instance-admin/users', '/instance-admin')).toBe(false)
	})

	it('matches a leaf route and its detail pages, not a sibling sharing a prefix', () => {
		expect(isNavPathActive('/instance-admin/users/42', '/instance-admin/users')).toBe(true)
		expect(isNavPathActive('/instance-admin/users-x', '/instance-admin/users')).toBe(false)
	})
})

describe('NAV_STRUCTURE', () => {
	it('has the eight sections, in order', () => {
		expect(NAV_STRUCTURE.map((entry) => entry.key)).toEqual([
			'overview',
			'organizations',
			'operations',
			'users',
			'field',
			'journal',
			'access',
			'server',
		])
	})

	it('gives every sub-tab of a multi-entry section an icon', () => {
		for (const entry of NAV_STRUCTURE) {
			if (entry.subTabs.length < 2) continue
			for (const subTab of entry.subTabs) expect('icon' in subTab && subTab.icon).toBeTruthy()
		}
	})
})

describe('activeSubTab', () => {
	it('picks Invitations, not Organisations, on the invitations page', () => {
		expect(
			activeSubTab(tab('organizations'), '/instance-admin/organizations/invitations')?.to,
		).toBe('/instance-admin/organizations/invitations')
	})

	it('keeps Organisations active on an Organization fiche', () => {
		expect(activeSubTab(tab('organizations'), '/instance-admin/organizations/abc-123')?.to).toBe(
			'/instance-admin/organizations',
		)
	})

	it('picks Données, not Santé, under Serveur', () => {
		expect(activeSubTab(tab('server'), '/instance-admin/server/data')?.to).toBe(
			'/instance-admin/server/data',
		)
		expect(activeSubTab(tab('server'), '/instance-admin/server')?.to).toBe('/instance-admin/server')
	})

	it('keeps Utilisateurs active on the Gestionnaires d’instance view and a user fiche', () => {
		expect(isTabActive(tab('users'), '/instance-admin/users/managers')).toBe(true)
		expect(isTabActive(tab('users'), '/instance-admin/users/42')).toBe(true)
		expect(isTabActive(tab('organizations'), '/instance-admin/users')).toBe(false)
	})
})
