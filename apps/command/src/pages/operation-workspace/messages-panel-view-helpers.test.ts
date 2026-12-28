import { describe, expect, it } from 'vitest'

import { filterMessagesByText, resolveCenterOnMapAssetId } from './messages-panel-view-helpers'

const ALL = {
	targetType: 'operation' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}

describe('filterMessagesByText', () => {
	const messages = [{ text: 'Bonjour Équipe' }, { text: 'RAS' }]
	it('matches case-insensitively and ignores surrounding blanks', () => {
		expect(filterMessagesByText(messages, '  équipe ')).toEqual([{ text: 'Bonjour Équipe' }])
	})
	it('leaves the list untouched for a blank query or no messages', () => {
		expect(filterMessagesByText(messages, '  ')).toBe(messages)
		expect(filterMessagesByText(undefined, 'ras')).toBeUndefined()
	})
})

describe('resolveCenterOnMapAssetId', () => {
	const assets = [
		{ id: 'a1', teamId: 't1' },
		{ id: 'a2', teamId: null },
	]
	it('centers on the Asset of an asset thread', () => {
		expect(
			resolveCenterOnMapAssetId({ ...ALL, targetType: 'asset', targetAssetId: 'a2' }, assets),
		).toBe('a2')
	})
	it('centers on the first Moyen of a team thread', () => {
		expect(
			resolveCenterOnMapAssetId({ ...ALL, targetType: 'team', targetTeamId: 't1' }, assets),
		).toBe('a1')
	})
	it('returns null for an empty team, the whole operation, or no thread', () => {
		expect(
			resolveCenterOnMapAssetId({ ...ALL, targetType: 'team', targetTeamId: 't9' }, assets),
		).toBeNull()
		expect(resolveCenterOnMapAssetId(ALL, assets)).toBeNull()
		expect(resolveCenterOnMapAssetId(null, assets)).toBeNull()
	})
})
