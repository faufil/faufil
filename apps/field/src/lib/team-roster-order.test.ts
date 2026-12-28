import { groupByTeamThenAsset } from './team-roster'

function rosterRow(overrides: Partial<Record<string, unknown>> = {}) {
	return {
		id: 'assignment-1',
		operationId: 'op-1',
		userId: 'user-other',
		assetId: 'asset-1',
		startedAt: new Date().toISOString(),
		endedAt: null,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		userName: 'Alex',
		userEmail: 'alex@example.test',
		assetName: 'Ambulance 1',
		assetTypeName: 'Ambulance',
		teamName: 'Alpha',
		statusLabel: 'Disponible',
		statusColor: '#22c55e',
		hasPosition: true,
		...overrides,
	} as never
}

// The server's row order varies between responses; the roster must not.
describe('groupByTeamThenAsset ordering', () => {
	const rows = [
		rosterRow({ userId: 'u1', assetId: 'a-none', assetName: 'Vélo 1', teamName: null }),
		rosterRow({ userId: 'u2', assetId: 'a-charlie', assetName: 'Charlie 1', teamName: 'Charlie' }),
		rosterRow({ userId: 'u3', assetId: 'a-zulu', assetName: 'Zulu', teamName: 'Mine' }),
		rosterRow({ userId: 'u4', assetId: 'a-bravo', assetName: 'Bravo 1', teamName: 'Bravo' }),
		rosterRow({ userId: 'u5', assetId: 'a-alpha', assetName: 'Alpha', teamName: 'Mine' }),
		rosterRow({ userId: 'user-me', assetId: 'a-mine', assetName: 'Patrouille', teamName: 'Mine' }),
	]

	function shape(teams: ReturnType<typeof groupByTeamThenAsset>) {
		return teams.map((team) => [team.teamName, team.assets.map((asset) => asset.assetName)])
	}

	const expected = [
		['Mine', ['Patrouille', 'Alpha', 'Zulu']],
		['Bravo', ['Bravo 1']],
		['Charlie', ['Charlie 1']],
		[null, ['Vélo 1']],
	]

	it('puts my Team first with my Asset first, whatever the order of the rows received', () => {
		expect(shape(groupByTeamThenAsset(rows, 'user-me'))).toEqual(expected)
		expect(shape(groupByTeamThenAsset([...rows].reverse(), 'user-me'))).toEqual(expected)
		const shuffled = [rows[3], rows[5], rows[0], rows[2], rows[4], rows[1]]
		expect(shape(groupByTeamThenAsset(shuffled, 'user-me'))).toEqual(expected)
	})

	it('puts Assets without a Team last, even when they hold my Asset', () => {
		const teams = groupByTeamThenAsset(
			[
				rosterRow({ userId: 'user-me', assetId: 'a-solo', assetName: 'Solo', teamName: null }),
				rosterRow({ userId: 'u2', assetId: 'a-b', assetName: 'Bravo 1', teamName: 'Bravo' }),
				rosterRow({ userId: 'u3', assetId: 'a-other', assetName: 'Autre', teamName: null }),
			],
			'user-me',
		)
		expect(shape(teams)).toEqual([
			['Bravo', ['Bravo 1']],
			[null, ['Solo', 'Autre']],
		])
	})
})
