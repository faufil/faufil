import {
	IDLE,
	type PoiCreationState,
	type PoiTypeOption,
	cancel,
	chooseType,
	openAddSheet,
	readyToCreate,
	requestTypeChange,
	setDangerous,
	setName,
	startFromPlace,
} from './poi-creation-flow'

const SECOURS: PoiTypeOption = {
	id: 'type-secours',
	name: 'Poste de secours',
	color: '#dc2626',
	icon: 'Cross',
	dangerous: false,
}
const DANGER: PoiTypeOption = {
	id: 'type-danger',
	name: 'Zone dangereuse',
	color: '#f59e0b',
	icon: 'AlertTriangle',
	dangerous: true,
}

const AIMED = { lat: 48.85, lon: 2.35 }
const SCROLLED_AWAY = { lat: 49.99, lon: 3.99 }

function filling(overrides: Partial<Extract<PoiCreationState, { step: 'filling' }>> = {}) {
	return {
		step: 'filling' as const,
		position: AIMED,
		poiType: SECOURS,
		name: SECOURS.name,
		dangerous: false,
		...overrides,
	}
}

// The old flow wrote to the server *first* (generic name, whichever type came
// first in an unordered list) and then opened a sheet to correct what every team had
// already seen. These tests pin the inverse: nothing leaves the device until the last
// confirmation.
describe('POI creation flow — nothing is written before confirmation', () => {
	it('offers no payload while still choosing a type', () => {
		expect(readyToCreate(IDLE)).toBeNull()
		expect(readyToCreate(openAddSheet())).toBeNull()
	})

	it('offers no payload while returning to the type list', () => {
		const state = requestTypeChange(filling())
		expect(readyToCreate(state)).toBeNull()
	})

	it('produces exactly one payload, only once everything is chosen', () => {
		expect(readyToCreate(filling())).toEqual({
			name: 'Poste de secours',
			poiTypeId: 'type-secours',
			lat: 48.85,
			lon: 2.35,
			dangerous: false,
		})
	})

	it('leaves nothing behind on cancel, from any step', () => {
		expect(cancel()).toEqual(IDLE)
		expect(readyToCreate(cancel())).toBeNull()
	})
})

describe('aiming', () => {
	// The heart of the redesign: the aim is committed when the type is picked, not read
	// live. Scrolling the map afterwards must not drag the point being created.
	it('freezes the aimed position at the moment the type is chosen', () => {
		const state = chooseType(openAddSheet(), SECOURS, AIMED)
		expect(state).toMatchObject({ step: 'filling', position: AIMED })

		// A later re-render with a different map centre changes nothing: the position
		// lives in the state, and nothing re-reads it.
		expect(readyToCreate(state)).toMatchObject({ lat: AIMED.lat, lon: AIMED.lon })
	})

	it('keeps the frozen position across "Changer", ignoring where the map has moved', () => {
		const filled = chooseType(openAddSheet(), SECOURS, AIMED)
		const changing = requestTypeChange(filled)
		expect(changing).toMatchObject({ step: 'changing-type', position: AIMED })

		// The map has since scrolled elsewhere; choosing a new type must not adopt it.
		const refilled = chooseType(changing, DANGER, SCROLLED_AWAY)
		expect(refilled).toMatchObject({ step: 'filling', position: AIMED })
		expect(readyToCreate(refilled)).toMatchObject({ lat: AIMED.lat, lon: AIMED.lon })
	})
})

describe('pre-filling', () => {
	it('seeds the name from the type’s own label', () => {
		expect(chooseType(openAddSheet(), DANGER, AIMED)).toMatchObject({
			name: 'Zone dangereuse',
		})
	})

	it('seeds the danger toggle from the type’s default', () => {
		expect(chooseType(openAddSheet(), DANGER, AIMED)).toMatchObject({ dangerous: true })
		expect(chooseType(openAddSheet(), SECOURS, AIMED)).toMatchObject({ dangerous: false })
	})

	// The flag is a snapshot of the *chosen* type's default, so switching
	// type has to bring its own default rather than keep the previous one.
	it('takes the new type’s danger default when the type is changed', () => {
		const filled = chooseType(openAddSheet(), SECOURS, AIMED)
		expect(filled).toMatchObject({ dangerous: false })

		const refilled = chooseType(requestTypeChange(filled), DANGER, AIMED)
		expect(refilled).toMatchObject({ dangerous: true, poiType: DANGER })
	})

	it('keeps an edited name across a type change — the user’s words outrank a default', () => {
		const named = setName(chooseType(openAddSheet(), SECOURS, AIMED), 'Citerne nord')
		const refilled = chooseType(requestTypeChange(named), DANGER, AIMED)
		expect(refilled).toMatchObject({ name: 'Citerne nord' })
	})

	it('honours an explicit danger override', () => {
		const overridden = setDangerous(chooseType(openAddSheet(), SECOURS, AIMED), true)
		expect(readyToCreate(overridden)).toMatchObject({ dangerous: true })
	})
})

describe('naming', () => {
	it('falls back to the type label when the field is cleared', () => {
		// Clearing a pre-filled field reads as "I don't want to name it", not as an
		// error — and no POI may be born nameless.
		expect(readyToCreate(setName(filling(), ''))).toMatchObject({ name: 'Poste de secours' })
		expect(readyToCreate(setName(filling(), '   '))).toMatchObject({ name: 'Poste de secours' })
	})

	it('trims what the user typed', () => {
		expect(readyToCreate(setName(filling(), '  Citerne nord  '))).toMatchObject({
			name: 'Citerne nord',
		})
	})
})

describe('the geocoder door', () => {
	const CAPITOLE = { lat: 43.6, lon: 1.44 }

	it('opens the choice of a Type at the found place, with none chosen for the person', () => {
		const state = startFromPlace(CAPITOLE, 'Place du Capitole')
		expect(state).toMatchObject({ step: 'choosing-type', position: CAPITOLE })
		expect(readyToCreate(state)).toBeNull()
	})

	it('keeps the place, named after it, once a Type is chosen', () => {
		const state = chooseType(startFromPlace(CAPITOLE, 'Place du Capitole'), DANGER, AIMED)
		const expected = { position: CAPITOLE, name: 'Place du Capitole', dangerous: true }
		expect(state).toMatchObject({ step: 'filling', poiType: DANGER, ...expected })
	})
})
