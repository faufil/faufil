import { mentionCandidates } from './mention-candidates'

const DRONE = '11111111-1111-4111-8111-111111111111'
const VTT = '22222222-2222-4222-8222-222222222222'

describe('mentionCandidates', () => {
	it('lists each Moyen once, with its Équipe, from the roster and the map', () => {
		const candidates = mentionCandidates({
			roster: [
				{ assetId: DRONE, assetName: 'Drone de veille', assetTypeIcon: 'Plane', teamName: 'Guets' },
				// Two people crew the drone: still one row.
				{ assetId: DRONE, assetName: 'Drone de veille', assetTypeIcon: 'Plane', teamName: 'Guets' },
			],
			positions: [
				{ assetId: DRONE, assetName: 'Drone de veille', icon: 'Plane', color: '#15803d' },
				// Without crew, only on the map; a copy cached before the Équipe was sent has none.
				{ assetId: VTT, assetName: 'VTT de liaison', icon: 'Bike', color: '#1d4ed8' },
			],
		})
		expect(candidates).toEqual([
			{
				id: DRONE,
				name: 'Drone de veille',
				teamName: 'Guets',
				icon: 'Plane',
				color: '#15803d',
			},
			{ id: VTT, name: 'VTT de liaison', teamName: null, icon: 'Bike', color: '#1d4ed8' },
		])
	})

	it('keeps the Équipe the map gives a Moyen without crew', () => {
		const [vtt] = mentionCandidates({
			roster: [],
			positions: [
				{ assetId: VTT, assetName: 'VTT', icon: 'Bike', color: '#000', teamName: 'Véhicules' },
			],
		})
		expect(vtt?.teamName).toBe('Véhicules')
	})
})
