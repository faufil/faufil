import { crewLine, othersOnField } from './others-on-field'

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
		userImage: null,
		userEmail: 'alex@example.test',
		assetName: 'Ambulance 1',
		assetTypeName: 'Ambulance',
		assetTypeIcon: 'Ambulance',
		teamName: 'Alpha',
		statusLabel: 'Disponible',
		statusColor: '#22c55e',
		hasPosition: true,
		...overrides,
	} as never
}

describe('othersOnField', () => {
	it("leaves out the caller's own Moyen, and a group left empty by it", () => {
		const teams = othersOnField(
			[
				rosterRow({ userId: 'user-me', assetId: 'a-mine', teamName: 'Alpha' }),
				rosterRow({ userId: 'u2', assetId: 'a-b', assetName: 'Bravo 1', teamName: 'Bravo' }),
			],
			'user-me',
		)
		expect(teams.map((team) => team.teamName)).toEqual(['Bravo'])
	})

	it("keeps the caller's Team first, under « Votre équipe », for its other Moyens", () => {
		const teams = othersOnField(
			[
				rosterRow({ userId: 'u2', assetId: 'a-b', assetName: 'Bravo 1', teamName: 'Bravo' }),
				rosterRow({ userId: 'user-me', assetId: 'a-mine', teamName: 'Alpha' }),
				rosterRow({ userId: 'u3', assetId: 'a-a', assetName: 'Alpha 2', teamName: 'Alpha' }),
			],
			'user-me',
		)
		expect(teams.map((team) => [team.teamName, team.isMine])).toEqual([
			['Alpha', true],
			['Bravo', false],
		])
		expect(teams[0].assets.map((asset) => asset.assetId)).toEqual(['a-a'])
	})

	it('keeps a Moyen without a Team, last', () => {
		const teams = othersOnField(
			[
				rosterRow({ userId: 'u3', assetId: 'a-solo', teamName: null }),
				rosterRow({ userId: 'u2', assetId: 'a-b', teamName: 'Bravo' }),
				rosterRow({ userId: 'user-me', assetId: 'a-mine', teamName: 'Alpha' }),
			],
			'user-me',
		)
		expect(teams.map((team) => team.teamName)).toEqual(['Bravo', null])
	})

	it('is empty when nobody else is on the field', () => {
		expect(othersOnField([rosterRow({ userId: 'user-me' })], 'user-me')).toEqual([])
	})

	it("carries the Moyen's position and Type icon", () => {
		const [team] = othersOnField(
			[rosterRow({ hasPosition: false, assetTypeIcon: 'Bike' })],
			'user-me',
		)
		expect(team.assets[0]).toMatchObject({ hasPosition: false, assetTypeIcon: 'Bike' })
	})
})

describe('crewLine', () => {
	const person = (userName: string) => ({ userId: userName, userName, userImage: null })

	it('joins the crew names', () => {
		expect(crewLine('4x4 Die', [person('Olivier Tessier'), person('Fanny Lacour')])).toBe(
			'Olivier Tessier, Fanny Lacour',
		)
	})

	it('drops the name of a lone crew member the Moyen is named after, spaces and case aside', () => {
		expect(crewLine('André', [person('André')])).toBe('')
		expect(crewLine('jean  dupont', [person('Jean Dupont')])).toBe('')
	})

	it('keeps the name when the Moyen is named after one of several crew members', () => {
		expect(crewLine('André', [person('André'), person('Lina')])).toBe('André, Lina')
	})

	it('is empty without a crew', () => {
		expect(crewLine('VSAV 1', [])).toBe('')
	})
})
