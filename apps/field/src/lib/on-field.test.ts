import { othersOnField } from './on-field'

function rosterRow(overrides: Partial<Record<string, unknown>> = {}) {
	return {
		id: 'assignment-1',
		operationId: 'op-1',
		userId: 'user-other',
		assetId: 'asset-1',
		userName: 'Alex',
		userImage: null,
		assetName: 'Ambulance 1',
		assetTypeName: 'Ambulance',
		assetTypeIcon: 'Ambulance',
		teamName: 'Alpha',
		statusLabel: 'Disponible',
		statusColor: '#22c55e',
		statusCode: null,
		hasPosition: true,
		...overrides,
	} as never
}

function uncrewed(overrides: Partial<Record<string, unknown>> = {}) {
	return {
		assetId: 'asset-free',
		assetName: 'Motopompe',
		assetTypeName: 'Remorque',
		assetTypeIcon: 'Truck',
		teamName: 'Alpha',
		statusLabel: 'Disponible',
		statusColor: '#22c55e',
		statusCode: null,
		hasPosition: false,
		...overrides,
	} as never
}

const names = (teams: ReturnType<typeof othersOnField>) =>
	teams.map((team) => [team.teamName, team.assets.map((asset) => asset.assetName)])

describe('othersOnField with the Moyens nobody is on', () => {
	it('puts them in their Team, sorted with the others, crew empty', () => {
		const teams = othersOnField([rosterRow({ assetName: 'Patrouille Valcroissant' })], 'user-me', [
			uncrewed({ assetName: 'Binôme Romeyer' }),
		])
		expect(names(teams)).toEqual([['Alpha', ['Binôme Romeyer', 'Patrouille Valcroissant']]])
		expect(teams[0]?.assets[0]).toMatchObject({ crew: [], isMine: false, hasPosition: false })
	})

	it('opens a group for a Team or « Sans équipe » that only they are in', () => {
		const teams = othersOnField([rosterRow()], 'user-me', [
			uncrewed({ assetId: 'a', assetName: 'Motopompe', teamName: 'Véhicules' }),
			uncrewed({ assetId: 'b', assetName: 'Groupe électrogène', teamName: null }),
		])
		expect(names(teams)).toEqual([
			['Alpha', ['Ambulance 1']],
			['Véhicules', ['Motopompe']],
			[null, ['Groupe électrogène']],
		])
	})

	it("keeps « Votre équipe » when the caller's own Moyen was the only crewed one", () => {
		const teams = othersOnField(
			[rosterRow({ userId: 'user-me', assetId: 'mine', teamName: 'Alpha' })],
			'user-me',
			[uncrewed({ teamName: 'Alpha' })],
		)
		expect(teams).toHaveLength(1)
		expect(teams[0]).toMatchObject({ teamName: 'Alpha', isMine: true })
		expect(teams[0]?.assets.map((asset) => asset.assetName)).toEqual(['Motopompe'])
	})

	it('does not add twice a Moyen the roster already shows with its crew', () => {
		const teams = othersOnField([rosterRow({ assetId: 'same' })], 'user-me', [
			uncrewed({ assetId: 'same' }),
		])
		expect(teams[0]?.assets).toHaveLength(1)
		expect(teams[0]?.assets[0]?.crew).toHaveLength(1)
	})
})
