import { getActivity } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	catalogOrder,
	checkedCount,
	defaultChecked,
	initialActivity,
	toSelection,
	toggleChecked,
} from './activity-selection'

// The rules of « Ajouter depuis une activité », apart from the dialog.
const empty = { poi: [], zone: [], asset: [] }
const event = getActivity('event')

describe('activity selection', () => {
	it('checks every Type of the Activity when nothing is in the lists', () => {
		const checked = defaultChecked(event, empty)
		expect(checkedCount(checked)).toBe(
			event.poiTypes.length + event.zoneTypes.length + event.assetTypes.length,
		)
	})

	it('leaves out a Type whose name is in the list, ignoring case and accents', () => {
		const checked = defaultChecked(event, {
			poi: ['victime', 'Poste de Commandement'],
			zone: [],
			asset: ['Equipe a pied'],
		})
		expect(checked.poi.has('casualty')).toBe(false)
		expect(checked.poi.size).toBe(event.poiTypes.length - 2)
		expect(checked.asset.size).toBe(event.assetTypes.length - 1)
	})

	it('matches the English name too', () => {
		const checked = defaultChecked(event, { poi: ['Casualty'], zone: [], asset: [] })
		expect(checked.poi.size).toBe(event.poiTypes.length - 1)
	})

	it('toggles one key and sends the checked keys only', () => {
		const first = event.zoneTypes[0]
		if (!first) throw new Error('event has zone types')
		const checked = toggleChecked(defaultChecked(event, empty), 'zone', first.key)
		const selection = toSelection(checked)
		expect(selection.zoneTypeKeys).not.toContain(first.key)
		expect(selection.zoneTypeKeys).toHaveLength(event.zoneTypes.length - 1)
		expect(toSelection(toggleChecked(checked, 'zone', first.key)).zoneTypeKeys).toContain(first.key)
	})

	it('puts the open page first', () => {
		expect(catalogOrder('poi')).toEqual(['poi', 'zone', 'asset'])
		expect(catalogOrder('zone')).toEqual(['zone', 'poi', 'asset'])
		expect(catalogOrder('asset')).toEqual(['asset', 'poi', 'zone'])
	})

	it('opens on the first Activity with something left to add', () => {
		expect(initialActivity(empty)).toBe('general')
		const general = getActivity('general')
		const names = (types: { name: { fr: string } }[]) => types.map((type) => type.name.fr)
		expect(
			initialActivity({
				poi: names(general.poiTypes),
				zone: names(general.zoneTypes),
				asset: names(general.assetTypes),
			}),
		).toBe('mountain-rescue')
	})
})
