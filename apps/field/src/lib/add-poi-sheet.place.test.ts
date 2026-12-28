import { goBack, openAllTypes } from './add-poi-sheet'
import { startFromPlace } from './poi-creation-flow'

// From a found place, the Type is chosen in the same sheet; the place's position
// is the POI's, whatever the reticle points at.

const CAPITOLE = { lat: 43.6, lon: 1.44 }
const RETICLE = { lat: 48.85, lon: 2.35 }

describe('choosing a Type from a found place', () => {
	const place = startFromPlace(CAPITOLE, 'Place du Capitole')

	it('« Tous les types » keeps the place, not the reticle', () => {
		expect(openAllTypes(place, RETICLE)).toMatchObject({ showAllTypes: true, position: CAPITOLE })
	})

	it('back to the first four keeps the place too', () => {
		expect(goBack(openAllTypes(place, RETICLE))).toMatchObject({
			showAllTypes: false,
			position: CAPITOLE,
		})
	})
})
