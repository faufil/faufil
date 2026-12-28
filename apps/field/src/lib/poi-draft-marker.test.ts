import { openAllTypes } from './add-poi-sheet'
import {
	IDLE,
	type PoiTypeOption,
	chooseType,
	openAddSheet,
	requestTypeChange,
} from './poi-creation-flow'
import { draftMarker, isAiming } from './poi-draft-marker'

const SECOURS: PoiTypeOption = {
	id: 'type-secours',
	name: 'Poste de secours',
	color: '#dc2626',
	icon: 'Cross',
	dangerous: false,
}
const AIMED = { lat: 48.85, lon: 2.35 }
const filling = (name = SECOURS.name) => ({ ...chooseType(openAddSheet(), SECOURS, AIMED), name })

describe('the reticle', () => {
	// Visible only while the position is still being chosen: once a type is picked the
	// position is frozen, and a sight that no longer aims anything would mislead.
	it('shows only while choosing where the new POI goes', () => {
		expect(isAiming(IDLE)).toBe(false)
		expect(isAiming(openAddSheet())).toBe(true)
		expect(isAiming(openAllTypes(openAddSheet(), AIMED))).toBe(false)
		expect(isAiming(filling())).toBe(false)
		expect(isAiming(requestTypeChange(filling()))).toBe(false)
	})

	it('leaves a marker where the POI will be, once the position is frozen', () => {
		expect(draftMarker(IDLE)).toBeNull()
		expect(draftMarker(openAddSheet())).toBeNull()
		expect(draftMarker(openAllTypes(openAddSheet(), AIMED))).toMatchObject({
			clientId: 'draft',
			lat: AIMED.lat,
			lon: AIMED.lon,
		})
		expect(draftMarker(filling('Citerne'))).toEqual({
			clientId: 'draft',
			name: 'Citerne',
			lat: AIMED.lat,
			lon: AIMED.lon,
			icon: SECOURS.icon,
			color: SECOURS.color,
		})
	})
})
