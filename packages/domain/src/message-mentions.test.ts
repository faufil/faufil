import { describe, expect, it } from 'vitest'

import {
	type MentionCandidate,
	followTextEdit,
	insertMention,
	mentionMatches,
	mentionTrigger,
	removeMentionBefore,
	shiftMentions,
	trimWithMentions,
} from './message-mentions'

const DRONE = '11111111-1111-4111-8111-111111111111'
const VTT = '22222222-2222-4222-8222-222222222222'

const candidates: MentionCandidate[] = [
	{ id: DRONE, name: 'Drone de veille', teamName: 'Guets' },
	{ id: VTT, name: 'VTT de liaison', teamName: 'Véhicules' },
	{ id: 'p', name: 'Patrouille Valcroissant', teamName: 'Patrouilles' },
	{ id: 'e', name: 'Équipe Élan', teamName: null },
]

describe('mentionTrigger', () => {
	it('opens on an @ at the start of a word, up to the caret', () => {
		expect(mentionTrigger('Rejoignez @v', 12)).toEqual({ start: 10, query: 'v' })
		expect(mentionTrigger('@', 1)).toEqual({ start: 0, query: '' })
		expect(mentionTrigger('ligne\n@dr', 9)).toEqual({ start: 6, query: 'dr' })
	})

	it('keeps spaces in the query, so a name of several words can be typed', () => {
		expect(mentionTrigger('vers @drone de', 14)).toEqual({ start: 5, query: 'drone de' })
	})

	it('opens nothing inside an e-mail address or a word', () => {
		expect(mentionTrigger('ecrire a jean@exemple.fr', 24)).toBeNull()
		expect(mentionTrigger('a@', 2)).toBeNull()
	})

	it('opens nothing across a line break or a second @', () => {
		expect(mentionTrigger('@dr\nx', 5)).toBeNull()
		expect(mentionTrigger('@a @', 4)).toEqual({ start: 3, query: '' })
	})

	it('opens nothing again after a Moyen is chosen, even when a longer name starts the same', () => {
		const vsav = { id: 'v1', name: 'VSAV', teamName: null }
		const vsav2 = { id: 'v2', name: 'VSAV 2', teamName: null }
		const chosen = insertMention('@VS', [], { start: 0, query: 'VS' }, 3, vsav)
		expect(chosen.text).toBe('@VSAV ')
		expect(mentionTrigger(chosen.text, chosen.caret, chosen.mentions)).toBeNull()
		expect(mentionMatches([vsav, vsav2], 'VSAV ', 'fr')).toHaveLength(1)
	})

	it('opens nothing with the caret at the end of a chosen name', () => {
		const mentions = [{ assetId: DRONE, start: 5, length: 16 }]
		expect(mentionTrigger('vers @Drone de veille', 21, mentions)).toBeNull()
		expect(mentionTrigger('vers @Drone de veille @d', 24, mentions)).toEqual({
			start: 22,
			query: 'd',
		})
	})
})

describe('mentionMatches', () => {
	const names = (query: string) => mentionMatches(candidates, query, 'fr').map((c) => c.name)

	it('matches the start of any word of the name, ignoring case and accents', () => {
		expect(names('v')).toEqual(['Drone de veille', 'Patrouille Valcroissant', 'VTT de liaison'])
		expect(names('ela')).toEqual(['Équipe Élan'])
		expect(names('EQUI')).toEqual(['Équipe Élan'])
	})

	it('matches several words in a row, not a part inside a word', () => {
		expect(names('drone de v')).toEqual(['Drone de veille'])
		expect(names('rone')).toEqual([])
	})

	it('lists every Moyen for a bare @, by name', () => {
		expect(names('')).toHaveLength(4)
	})
})

describe('insertMention', () => {
	it('writes the name after the @, then a space, and records where it is', () => {
		const result = insertMention('Rejoignez @v', [], { start: 10, query: 'v' }, 12, candidates[0])
		expect(result.text).toBe('Rejoignez @Drone de veille ')
		expect(result.mentions).toEqual([{ assetId: DRONE, start: 10, length: 16 }])
		expect(result.caret).toBe(27)
	})

	it('moves the mentions written after it', () => {
		const later = [{ assetId: VTT, start: 4, length: 15 }]
		const result = insertMention('@d  @VTT de liaison', later, { start: 0, query: 'd' }, 2, {
			...candidates[0],
		})
		expect(result.text).toBe('@Drone de veille   @VTT de liaison')
		expect(result.mentions).toEqual([
			{ assetId: DRONE, start: 0, length: 16 },
			{ assetId: VTT, start: 19, length: 15 },
		])
	})
})

describe('followTextEdit', () => {
	const text = 'Va 😀 vers @Drone de veille et é'
	const mention = { assetId: DRONE, start: 11, length: 16 }

	it('moves a mention by an edit before it, emojis and accents counted as the text counts them', () => {
		const next = 'Va 😀😀 vers @Drone de veille et é'
		expect(followTextEdit(text, next, [mention], 5)).toEqual([{ ...mention, start: 13 }])
		const shorter = 'V vers @Drone de veille et é'
		expect(followTextEdit(text, shorter, [mention], 1)).toEqual([{ ...mention, start: 7 }])
	})

	it('keeps a mention when the edit is after it, even right at its end', () => {
		expect(followTextEdit(text, `${text}!`, [mention], text.length + 1)).toEqual([mention])
		const atEnd = `${text.slice(0, 27)}s${text.slice(27)}`
		expect(followTextEdit(text, atEnd, [mention], 28)).toEqual([mention])
	})

	it('drops a mention whose name is changed: it is ordinary text again', () => {
		const edited = text.replace('veille', 'veile')
		expect(followTextEdit(text, edited, [mention], 24)).toEqual([])
	})

	it('moves, not drops, a mention when an @ is typed just before it', () => {
		const next = 'x @@Drone'
		expect(followTextEdit('x @Drone', next, [{ assetId: DRONE, start: 2, length: 6 }], 3)).toEqual([
			{ assetId: DRONE, start: 3, length: 6 },
		])
	})

	it('drops a mention when the whole text is replaced', () => {
		expect(followTextEdit(text, 'autre', [mention], 5)).toEqual([])
	})
})

describe('removeMentionBefore', () => {
	it('removes the whole name when the caret is at its end', () => {
		const mentions = [{ assetId: DRONE, start: 3, length: 16 }]
		expect(removeMentionBefore('Va @Drone de veille ok', mentions, 19)).toEqual({
			text: 'Va  ok',
			mentions: [],
			caret: 3,
		})
	})

	it('does nothing elsewhere', () => {
		const mentions = [{ assetId: DRONE, start: 3, length: 16 }]
		expect(removeMentionBefore('Va @Drone de veille ok', mentions, 20)).toBeNull()
		expect(removeMentionBefore('Va @Drone de veille ok', mentions, 10)).toBeNull()
	})
})

describe('trimWithMentions', () => {
	it('trims the text and moves the mentions with it', () => {
		expect(
			trimWithMentions('  @VTT de liaison ', [{ assetId: VTT, start: 2, length: 15 }]),
		).toEqual({ text: '@VTT de liaison', mentions: [{ assetId: VTT, start: 0, length: 15 }] })
	})
})

describe('shiftMentions', () => {
	it('moves every mention by the same count', () => {
		expect(shiftMentions([{ assetId: VTT, start: 2, length: 15 }], 4)).toEqual([
			{ assetId: VTT, start: 6, length: 15 },
		])
	})
})
