import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import { messageAuthorName } from './message-author-name'

const t = ((key: string) =>
	key === 'workspace.messages.nameRemoved' ? 'Nom retiré' : key) as TFunction

describe('messageAuthorName', () => {
	it('reads « Nom retiré » once the retention sweep removed the author', () => {
		expect(messageAuthorName({ authorName: null, authorNameRemoved: true }, t)).toBe('Nom retiré')
	})

	it('keeps the name, and nothing for a deleted account', () => {
		expect(messageAuthorName({ authorName: 'Jean', authorNameRemoved: false }, t)).toBe('Jean')
		expect(messageAuthorName({ authorName: null, authorNameRemoved: false }, t)).toBeNull()
	})
})
