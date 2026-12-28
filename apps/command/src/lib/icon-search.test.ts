import { ICON_NAMES, ICON_THEMES, type IconName } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'

import { type IconText, groupIconsByTheme, moveInSections, searchIcons } from './icon-search'

const fr = createI18nInstance('fr')
const en = createI18nInstance('en')

beforeAll(async () => {
	for (const i18n of [fr, en]) {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	}
})

function textIn(i18n: typeof fr): IconText {
	return {
		label: (name) => i18n.t(`iconPicker.names.${name}`),
		keywords: (name) => i18n.t(`iconPicker.keywords.${name}`),
	}
}

describe('searchIcons', () => {
	it.each<[string, IconName]>([
		['zodiac', 'InflatableBoat'],
		['4x4', 'OffRoadCar'],
		['hélico', 'Helicopter'],
		['helico', 'Helicopter'],
		['poids lourd', 'HeavyTruck'],
		['Poids Lourd', 'HeavyTruck'],
		['bouée', 'LifeBuoy'],
		['bouee', 'LifeBuoy'],
		['caisse', 'Package'],
		['CAÏSSE', 'Package'],
	])('« %s » finds %s in French', (query, expected) => {
		expect(searchIcons(query, textIn(fr))).toContain(expected)
	})

	it.each<[string, IconName]>([
		['fumée', 'Smoke'],
		['DAE', 'Defibrillator'],
		['brancard', 'Stretcher'],
		['gibier', 'Deer'],
		['pelle', 'Excavator'],
		['éolienne', 'WindTurbine'],
		['grotte', 'Cave'],
		['sans réseau', 'WifiOff'],
	])('« %s » finds %s', (query, expected) => {
		expect(searchIcons(query, textIn(fr))).toContain(expected)
	})

	it('searches in the interface language', () => {
		expect(searchIcons('lifebuoy', textIn(en))).toContain('LifeBuoy')
		expect(searchIcons('lifebuoy', textIn(fr))).not.toContain('LifeBuoy')
	})

	it('puts icons whose name matches before those matched by a synonym', () => {
		const results = searchIcons('poids lourd', textIn(fr))
		expect(results[0]).toBe('HeavyTruck')
	})

	it('returns nothing for an unknown word', () => {
		expect(searchIcons('xyzzy', textIn(fr))).toEqual([])
	})
})

describe('groupIconsByTheme', () => {
	it('lists every icon once, under the themes in their display order', () => {
		const groups = groupIconsByTheme()
		expect(groups.map((group) => group.theme)).toEqual([...ICON_THEMES])
		expect(groups.flatMap((group) => group.icons).sort()).toEqual([...ICON_NAMES].sort())
	})
})

describe('moveInSections', () => {
	// Two sections, 3 columns: [0 1 2 / 3 4] then [0 1 2 / 3].
	const sections = [
		['a', 'b', 'c', 'd', 'e'],
		['f', 'g', 'h', 'i'],
	]
	const move = (section: number, index: number, key: string) =>
		moveInSections(sections, { section, index }, key, 3)

	it('moves left and right through the whole list', () => {
		expect(move(0, 4, 'ArrowRight')).toEqual({ section: 1, index: 0 })
		expect(move(1, 0, 'ArrowLeft')).toEqual({ section: 0, index: 4 })
		expect(move(1, 3, 'ArrowRight')).toEqual({ section: 1, index: 3 })
	})

	it('keeps the column going down, into the next section', () => {
		expect(move(0, 1, 'ArrowDown')).toEqual({ section: 0, index: 4 })
		expect(move(0, 2, 'ArrowDown')).toEqual({ section: 0, index: 4 })
		expect(move(0, 4, 'ArrowDown')).toEqual({ section: 1, index: 1 })
		expect(move(1, 3, 'ArrowDown')).toEqual({ section: 1, index: 3 })
	})

	it('keeps the column going up, and leaves the grid from the first row', () => {
		expect(move(1, 2, 'ArrowUp')).toEqual({ section: 0, index: 4 })
		expect(move(1, 0, 'ArrowUp')).toEqual({ section: 0, index: 3 })
		expect(move(0, 4, 'ArrowUp')).toEqual({ section: 0, index: 1 })
		expect(move(0, 1, 'ArrowUp')).toBeNull()
	})
})

describe('icon text', () => {
	it.each([
		['fr', fr],
		['en', en],
	] as const)('names every icon and theme in %s', (_locale, i18n) => {
		for (const name of ICON_NAMES) {
			expect(i18n.exists(`iconPicker.names.${name}`), name).toBe(true)
			expect(i18n.exists(`iconPicker.keywords.${name}`), name).toBe(true)
		}
		for (const theme of ICON_THEMES) {
			expect(i18n.exists(`iconPicker.themes.${theme}`), theme).toBe(true)
		}
	})
})
