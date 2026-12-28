import { type SearchEntity, resolveSearchView } from './map-search-view'

function entity(id: string, name: string, lat: number, kind: SearchEntity['kind']) {
	return { kind, id, name, lat, lon: 4.85, icon: 'Flag', color: '#3b82f6' } satisfies SearchEntity
}

const entities = [
	entity('secours', 'Poste de secours', 45.758, 'poi'),
	entity('equipe', 'Équipe Rhône', 45.753, 'moyen'),
	entity('mine', 'Mon VSAV', 45.75, 'moyen'),
]

function view(query: string) {
	return resolveSearchView({
		query,
		entities,
		ownAssetId: 'mine',
		from: { lat: 45.75, lon: 4.85 },
		locale: 'fr',
		placesUnavailable: false,
		placesAnswer: null,
	})
}

// Your own Moyen is where you stand, at 0 m: it is not a place to go to.
describe('resolveSearchView, your own Moyen', () => {
	it('is left out of « Les plus proches »', () => {
		expect(view('').entities.map((row) => row.item.id)).toEqual(['equipe', 'secours'])
	})

	it('is still found by name', () => {
		expect(view('vsav').entities.map((row) => row.item.id)).toEqual(['mine'])
	})
})
