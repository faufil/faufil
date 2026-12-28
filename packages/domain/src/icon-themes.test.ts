import { describe, expect, it } from 'vitest'
import { ICON_NAMES } from './icon'
import { ICON_THEME, ICON_THEMES } from './icon-themes'

describe('ICON_THEME', () => {
	it('gives every icon exactly one known theme', () => {
		expect(Object.keys(ICON_THEME).sort()).toEqual([...ICON_NAMES].sort())
		for (const name of ICON_NAMES) expect(ICON_THEMES).toContain(ICON_THEME[name])
	})

	it('leaves no theme empty', () => {
		const used = new Set(Object.values(ICON_THEME))
		expect(ICON_THEMES.filter((theme) => !used.has(theme))).toEqual([])
	})
})
