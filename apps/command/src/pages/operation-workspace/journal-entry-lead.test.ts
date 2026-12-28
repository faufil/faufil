import { describe, expect, it } from 'vitest'

import { journalEntryLead } from './journal-entry-lead'

const PHOTO = 'https://api.example/uploads/marion.jpg'

function entry(overrides: Partial<Parameters<typeof journalEntryLead>[0]>) {
	return {
		kind: 'system' as const,
		code: null,
		content: '',
		authorName: 'Marion Peyre',
		authorImage: PHOTO,
		...overrides,
	}
}

describe('journalEntryLead', () => {
	it('puts the bold name in place of a Message entry’s « Nom: »', () => {
		expect(
			journalEntryLead(entry({ code: 'MESSAGE_SENT', content: 'Marion Peyre: Bien reçu.' })),
		).toEqual({
			kind: 'person',
			name: 'Marion Peyre',
			image: PHOTO,
			boldName: 'Marion Peyre',
			text: 'Bien reçu.',
		})
	})

	it('does the same for a field Message', () => {
		expect(
			journalEntryLead(entry({ code: 'UPSTREAM_MESSAGE_SENT', content: 'Marion Peyre: On y va.' })),
		).toMatchObject({ kind: 'person', boldName: 'Marion Peyre', text: 'On y va.' })
	})

	it('keeps the text as stored when the author has been renamed since', () => {
		expect(
			journalEntryLead(
				entry({
					code: 'MESSAGE_SENT',
					content: 'Marion P.: Bien reçu.',
					authorName: 'Marion Peyre',
				}),
			),
		).toEqual({
			kind: 'person',
			name: 'Marion Peyre',
			image: PHOTO,
			boldName: null,
			text: 'Marion P.: Bien reçu.',
		})
	})

	it('gives an entry written by hand its author’s photo and bold name before the text', () => {
		expect(journalEntryLead(entry({ kind: 'manual', content: 'Fumée au bois de Laval' }))).toEqual({
			kind: 'person',
			name: 'Marion Peyre',
			image: PHOTO,
			boldName: 'Marion Peyre',
			text: 'Fumée au bois de Laval',
		})
	})

	it('keeps the gear on every other automatic entry, even with an actor', () => {
		expect(
			journalEntryLead(entry({ code: 'ASSET_STATUS_CHANGED', content: 'Binôme Laval → Engagé' })),
		).toEqual({ kind: 'system', text: 'Binôme Laval → Engagé' })
	})

	it('falls back to the gear for a Message entry whose author is gone', () => {
		expect(
			journalEntryLead(
				entry({ code: 'MESSAGE_SENT', content: 'Bien reçu.', authorName: null, authorImage: null }),
			),
		).toEqual({ kind: 'system', text: 'Bien reçu.' })
	})

	it('shows no photo for an entry written by hand by a deleted account', () => {
		expect(
			journalEntryLead(
				entry({ kind: 'manual', content: 'RAS', authorName: '', authorImage: null }),
			),
		).toEqual({ kind: 'none', text: 'RAS' })
	})

	it('shows initials for an author without a photo', () => {
		expect(
			journalEntryLead(entry({ kind: 'manual', content: 'RAS', authorImage: null })),
		).toMatchObject({ kind: 'person', image: null })
	})
})
