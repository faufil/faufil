import type { CommandReleaseNote } from '@faufil/i18n'
import { describe, expect, it } from 'vitest'

import { hasUnseenWhatsNew, markWhatsNewSeen, readSeenWhatsNewWeek } from './whats-new'

const line = { icon: 'map', fr: 'Affichez la carte', en: 'Show the map' } as const
const notes: CommandReleaseNote[] = [
	{ week: '2026-12-28', lines: [line, line, line] },
	{ week: '2026-12-21', lines: [line] },
]
const oldAccount = new Date('2026-01-01T10:00:00Z')

function memoryStorage(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial))
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
	}
}

describe('hasUnseenWhatsNew', () => {
	it('shows a note never seen in this browser', () => {
		expect(hasUnseenWhatsNew(notes, null, oldAccount)).toBe(true)
	})

	it('hides the note once its week is seen', () => {
		expect(hasUnseenWhatsNew(notes, '2026-12-28', oldAccount)).toBe(false)
	})

	it('shows the note of a new week after an older one was seen', () => {
		expect(hasUnseenWhatsNew(notes, '2026-12-21', oldAccount)).toBe(true)
	})

	it('keeps a line added the same week hidden: the week is what is seen', () => {
		const grown = [{ ...notes[0], lines: [...notes[0].lines, line] }, notes[1]]
		expect(hasUnseenWhatsNew(grown, '2026-12-28', oldAccount)).toBe(false)
	})

	it('shows nothing to an account created after the end of that week', () => {
		expect(hasUnseenWhatsNew(notes, null, new Date('2027-01-04T08:00:00Z'))).toBe(false)
	})

	it('shows the note to an account created during that week', () => {
		expect(hasUnseenWhatsNew(notes, null, new Date('2027-01-03T20:00:00Z'))).toBe(true)
	})

	it('shows nothing when there is no note', () => {
		expect(hasUnseenWhatsNew([], null, oldAccount)).toBe(false)
	})
})

describe('seen week storage', () => {
	it('reads back the week it wrote', () => {
		const storage = memoryStorage()
		expect(readSeenWhatsNewWeek(storage)).toBeNull()
		markWhatsNewSeen(storage, '2026-12-28')
		expect(readSeenWhatsNewWeek(storage)).toBe('2026-12-28')
	})

	it('treats a broken storage as nothing seen, and writing to it as a no-op', () => {
		const broken = {
			getItem: () => {
				throw new Error('blocked')
			},
			setItem: () => {
				throw new Error('blocked')
			},
		}
		expect(readSeenWhatsNewWeek(broken)).toBeNull()
		expect(() => markWhatsNewSeen(broken, '2026-12-28')).not.toThrow()
	})
})
