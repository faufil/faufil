import { describe, expect, it } from 'vitest'

import { planTemporaryAssetNames, replaceNames } from './temporary-asset-rename'

const asset = (id: string, name: string, temporary = true) => ({
	id,
	name,
	operationId: 'op',
	temporary,
})

describe('planTemporaryAssetNames', () => {
	it('numbers in creation order, skipping numbers already taken', () => {
		const plan = planTemporaryAssetNames(
			[asset('a', 'Jean Dupont'), asset('b', 'Moyen temporaire 1'), asset('c', 'Marie Curie')],
			new Set(['a', 'b', 'c']),
		)
		expect(plan).toEqual([
			{ id: 'a', oldName: 'Jean Dupont', newName: 'Moyen temporaire 2' },
			{ id: 'c', oldName: 'Marie Curie', newName: 'Moyen temporaire 3' },
		])
	})

	it('leaves an ordinary Moyen and one not asked for alone, but counts their numbers', () => {
		const plan = planTemporaryAssetNames(
			[
				asset('a', 'Moyen temporaire 1', false),
				asset('b', 'Jean Dupont'),
				asset('c', 'VL 2', false),
				asset('d', 'Paul Martin'),
			],
			new Set(['b', 'c']),
		)
		expect(plan).toEqual([{ id: 'b', oldName: 'Jean Dupont', newName: 'Moyen temporaire 2' }])
	})

	it('renames a Moyen renamed by hand, whatever its name', () => {
		const plan = planTemporaryAssetNames([asset('a', 'Binôme nord')], new Set(['a']))
		expect(plan).toEqual([{ id: 'a', oldName: 'Binôme nord', newName: 'Moyen temporaire 1' }])
	})

	it('renumbers the second of two Moyens named alike by hand', () => {
		const plan = planTemporaryAssetNames(
			[asset('a', 'Moyen temporaire 1'), asset('b', 'Moyen temporaire 1')],
			new Set(['a', 'b']),
		)
		expect(plan).toEqual([
			{ id: 'b', oldName: 'Moyen temporaire 1', newName: 'Moyen temporaire 2' },
		])
	})
})

describe('replaceNames', () => {
	it('replaces once, even when the name is part of the replacement', () => {
		expect(replaceNames('Moyen Moyen créé', ['Moyen'], 'Moyen temporaire 1')).toBe(
			'Moyen temporaire 1 Moyen temporaire 1 créé',
		)
	})

	it('replaces the longer of two overlapping names first, and reads them as plain text', () => {
		expect(
			replaceNames('Jean D. (a.k.a Jean) parti', ['Jean', 'Jean D.'], 'Moyen temporaire 3'),
		).toBe('Moyen temporaire 3 (a.k.a Moyen temporaire 3) parti')
		expect(replaceNames('a+b', ['a+b'], 'X')).toBe('X')
	})

	it('leaves the text alone for an empty name', () => {
		expect(replaceNames('Moyen créé', [''], 'X')).toBe('Moyen créé')
	})
})
