import { describe, expect, it } from 'vitest'

import { NO_TEAM, groupAssetsByTeam } from './group-assets-by-team'

const alpha = { id: 't1', name: 'Alpha' }
const bravo = { id: 't2', name: 'Bravo' }

describe('groupAssetsByTeam', () => {
	it('groups Moyens under their Team and keeps empty Teams', () => {
		const groups = groupAssetsByTeam(
			[alpha, bravo],
			[
				{ id: 'a1', teamId: 't1' },
				{ id: 'a2', teamId: null },
			],
		)
		expect(groups.map((group) => [group.key, group.assets.map((asset) => asset.id)])).toEqual([
			['t1', ['a1']],
			['t2', []],
			[NO_TEAM, ['a2']],
		])
	})

	it('omits « Sans équipe » when every Moyen has a Team', () => {
		const groups = groupAssetsByTeam([alpha], [{ id: 'a1', teamId: 't1' }])
		expect(groups.map((group) => group.key)).toEqual(['t1'])
	})

	it('puts a Moyen whose Team was deleted under « Sans équipe »', () => {
		const groups = groupAssetsByTeam([bravo], [{ id: 'a1', teamId: 't1' }])
		expect(groups.at(-1)).toMatchObject({ key: NO_TEAM, team: null, assets: [{ id: 'a1' }] })
	})
})
