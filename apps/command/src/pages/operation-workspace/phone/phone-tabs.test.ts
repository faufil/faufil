import { describe, expect, it } from 'vitest'

import { phoneBarTab, phoneFrame, workspaceSegment } from './phone-tabs'

describe('phone tabs', () => {
	it('reads the workspace tab of an address', () => {
		expect(workspaceSegment('/operations/op-1/equipes')).toBe('equipes')
		expect(workspaceSegment('/operations/op-1/parametres/general')).toBe('parametres')
		expect(workspaceSegment('/organizations/org-1')).toBeUndefined()
	})

	it('lights the bar tab of the five tabs, and « Plus » for what it lists', () => {
		expect(phoneBarTab('/operations/op-1/equipes')).toBe('equipes')
		expect(phoneBarTab('/operations/op-1/journal')).toBe('journal')
		for (const tab of ['routing', 'calques', 'files', 'timeTravel', 'parametres/general', 'plus']) {
			expect(phoneBarTab(`/operations/op-1/${tab}`)).toBe('plus')
		}
	})

	it('puts map tabs in the bottom half and the others over the whole screen', () => {
		expect(['equipes', 'poi', 'routing', 'calques'].map(phoneFrame)).toEqual(Array(4).fill('sheet'))
		expect(['messages', 'files', 'journal', 'plus'].map(phoneFrame)).toEqual(Array(4).fill('full'))
		expect(phoneFrame('timeTravel')).toBe('none')
	})
})
