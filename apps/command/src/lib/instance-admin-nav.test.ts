import { describe, expect, it } from 'vitest'

import { NAV_ENTRIES, NAV_GROUPS, activeNavEntry, isNavPathActive } from './instance-admin-nav'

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

describe('NAV_GROUPS', () => {
	it('lists the entries in menu order', () => {
		expect(NAV_ENTRIES.map((entry) => entry.labelKey.replace('instanceAdmin.nav.', ''))).toEqual([
			'overview',
			'organizations',
			'invitations',
			'users',
			'operations',
			'field',
			'feedback',
			'actions',
			'registry',
			'agents',
			'applications',
			'apiKeys',
			'health',
			'data',
		])
		expect(NAV_GROUPS.map((group) => group.key)).toEqual([
			'main',
			'accounts',
			'activity',
			'access',
			'server',
		])
	})
})

describe('activeNavEntry', () => {
	const active = (pathname: string) => activeNavEntry(pathname)?.to

	it('picks Invitations, not Organisations, on the invitations page', () => {
		expect(active('/instance-admin/organizations/invitations')).toBe(
			'/instance-admin/organizations/invitations',
		)
	})

	it('keeps an entry active on its fiches', () => {
		expect(active('/instance-admin/organizations/abc-123')).toBe('/instance-admin/organizations')
		expect(active('/instance-admin/users/42')).toBe('/instance-admin/users')
		expect(active('/instance-admin/access/agents/a1')).toBe('/instance-admin/access/agents')
		expect(active('/instance-admin/operations/o1/journal')).toBe('/instance-admin/operations')
		expect(active('/instance-admin/field-supervision/o1/a1')).toBe(
			'/instance-admin/field-supervision',
		)
	})

	it('picks Données, not Santé, under Serveur', () => {
		expect(active('/instance-admin/server/data')).toBe('/instance-admin/server/data')
		expect(active('/instance-admin/server')).toBe('/instance-admin/server')
	})

	it('picks the Vue d’ensemble only on the root', () => {
		expect(active('/instance-admin')).toBe('/instance-admin')
		expect(active('/instance-admin/journal/actions')).toBe('/instance-admin/journal/actions')
	})
})
