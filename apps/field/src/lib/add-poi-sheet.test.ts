import {
	filterPoiTypes,
	goBack,
	needsAllTypesButton,
	openAllTypes,
	quickTypes,
	showsAllTypes,
} from './add-poi-sheet'
import {
	type PoiTypeOption,
	chooseType,
	openAddSheet,
	requestTypeChange,
	setDangerous,
} from './poi-creation-flow'

function poiType(id: string, name: string): PoiTypeOption {
	return { id, name, color: '#dc2626', icon: 'Cross', dangerous: false }
}

const SECOURS = poiType('type-secours', 'Poste de secours')
const DANGER = poiType('type-danger', 'Zone dangereuse')
const RASSEMBLEMENT = poiType('type-rassemblement', 'Point de rassemblement')
const PC = poiType('type-pc', 'Poste de commandement')
const EAU = poiType('type-eau', 'Point d’eau')
const TYPES = [SECOURS, DANGER, RASSEMBLEMENT, PC, EAU]

const AIMED = { lat: 48.85, lon: 2.35 }
const filling = (name = SECOURS.name) => ({ ...chooseType(openAddSheet(), SECOURS, AIMED), name })

describe('the « Ajouter un POI » sheet', () => {
	// "The first four" only means something because the catalog has an order.
	it('offers the first four types, in catalog order', () => {
		expect(quickTypes(TYPES)).toEqual([SECOURS, DANGER, RASSEMBLEMENT, PC])
	})

	it('offers them all when there are four or fewer', () => {
		expect(quickTypes([SECOURS, DANGER])).toEqual([SECOURS, DANGER])
		expect(quickTypes([])).toEqual([])
	})

	it('shows « Tous les types » only when it would reveal something new', () => {
		expect(needsAllTypesButton(TYPES)).toBe(true)
		expect(needsAllTypesButton([SECOURS, DANGER, RASSEMBLEMENT, PC])).toBe(false)
		expect(needsAllTypesButton([])).toBe(false)
	})

	it('goes to the full list and back', () => {
		const all = openAllTypes(openAddSheet(), AIMED)
		expect(all).toMatchObject({ step: 'choosing-type', showAllTypes: true })
		expect(showsAllTypes(all)).toBe(true)
		expect(goBack(all)).toMatchObject({ step: 'choosing-type', showAllTypes: false })
	})

	// The full list is a taller sheet that would move the reticle: the position is
	// the one aimed at when « Tous les types » was tapped.
	it('keeps the position aimed at when « Tous les types » was tapped', () => {
		const all = openAllTypes(openAddSheet(), AIMED)
		const chosen = chooseType(all, SECOURS, { lat: 0, lon: 0 })
		expect(chosen).toMatchObject({ step: 'filling', position: AIMED })
	})

	it('forgets that position on the way back to the first four', () => {
		const back = goBack(openAllTypes(openAddSheet(), AIMED))
		expect(back).toEqual(openAddSheet())
		const elsewhere = { lat: 45.75, lon: 4.85 }
		expect(chooseType(back, SECOURS, elsewhere)).toMatchObject({ position: elsewhere })
	})

	// Going back from « Changer de type » returns to the form as it was: nothing typed or
	// toggled is lost for having looked at the other types.
	it('goes back from « Changer de type » to the form, keeping the draft', () => {
		const draft = setDangerous({ ...filling('Citerne nord') }, true)
		const changing = requestTypeChange(draft)
		expect(goBack(openAllTypes(changing, { lat: 0, lon: 0 }))).toEqual(changing)
		expect(goBack(changing)).toEqual(draft)
	})

	it('reaches the full list from « Changer de type » too, keeping the frozen position', () => {
		const changing = requestTypeChange(filling())
		expect(openAllTypes(changing, { lat: 0, lon: 0 })).toMatchObject({
			step: 'changing-type',
			showAllTypes: true,
			position: AIMED,
		})
	})
})

describe('searching a type', () => {
	it('ignores accents and case', () => {
		expect(filterPoiTypes(TYPES, 'POINT D’EAU')).toEqual([EAU])
		expect(filterPoiTypes(TYPES, "point d'eau")).toEqual([EAU])
		expect(filterPoiTypes(TYPES, 'dangéreuse')).toEqual([DANGER])
		expect(filterPoiTypes([{ ...EAU, name: 'Château d’eau' }], 'chateau')).toHaveLength(1)
	})

	it('matches anywhere in the name, in catalog order', () => {
		expect(filterPoiTypes(TYPES, 'poste')).toEqual([SECOURS, PC])
	})

	it('keeps every type for an empty or blank query', () => {
		expect(filterPoiTypes(TYPES, '')).toEqual(TYPES)
		expect(filterPoiTypes(TYPES, '   ')).toEqual(TYPES)
	})
})
