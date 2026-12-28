import type { AssetCopyPreview } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	copyOrganizationsOf,
	groupPreview,
	groupState,
	initialSelection,
	toggleAsset,
	toggleGroup,
} from './reuse-assets-selection'

const north = '00000000-0000-4000-8000-000000000001'
const asset = (id: string, teamId: string | null, alreadyPresent = false) => ({
	id,
	name: id,
	teamId,
	typeName: 'VSAV',
	typeIcon: 'Truck' as const,
	typeProfile: 'vehicle' as const,
	alreadyPresent,
})

const preview: AssetCopyPreview = {
	teams: [{ id: north, name: 'Nord' }],
	assets: [asset('a', north), asset('b', north, true), asset('c', null)],
}

describe('reuse assets selection', () => {
	it('groups by Team, then the Moyens without one', () => {
		expect(groupPreview(preview).map((group) => [group.teamName, group.assets.length])).toEqual([
			['Nord', 2],
			[null, 1],
		])
	})

	it('ticks everything except what is already present', () => {
		expect([...initialSelection(preview)].sort()).toEqual(['a', 'c'])
	})

	it('ticks a whole Team, then unticks it', () => {
		const [northGroup] = groupPreview(preview)
		if (!northGroup) throw new Error('missing group')
		const start = initialSelection(preview)
		expect(groupState(start, northGroup)).toBe('some')
		const all = toggleGroup(start, northGroup)
		expect(groupState(all, northGroup)).toBe('all')
		const none = toggleGroup(all, northGroup)
		expect(groupState(none, northGroup)).toBe('none')
		expect(none.has('c')).toBe(true)
	})

	it('toggles one Moyen', () => {
		expect(toggleAsset(new Set(['a']), 'a').has('a')).toBe(false)
		expect(toggleAsset(new Set(), 'a').has('a')).toBe(true)
	})
})

describe('copyOrganizationsOf', () => {
	const organizations = [
		{ id: 'a', name: 'A', isOwner: true },
		{ id: 'b', name: 'B', isOwner: false },
	]

	it('gives an Admin every participating Organization', () => {
		expect(copyOrganizationsOf(organizations, { role: 'ADMIN', organizationId: null })).toEqual([
			{ id: 'a', name: 'A' },
			{ id: 'b', name: 'B' },
		])
	})

	it('gives an Éditeur their own only, and nothing to a Membre', () => {
		expect(copyOrganizationsOf(organizations, { role: 'EDITOR', organizationId: 'b' })).toEqual([
			{ id: 'b', name: 'B' },
		])
		expect(copyOrganizationsOf(organizations, { role: 'MEMBER', organizationId: 'b' })).toEqual([])
		expect(copyOrganizationsOf(organizations, null)).toEqual([])
	})
})
