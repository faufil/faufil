import { messageAuthorName } from './message-author-label'

const LABELS = { deletedAuthor: 'Compte supprimé', nameRemoved: 'Nom retiré' }

describe('messageAuthorName', () => {
	it('reads the name when there is one', () => {
		expect(messageAuthorName({ authorName: 'Jean', authorNameRemoved: false }, LABELS)).toBe('Jean')
	})

	it('reads « Nom retiré » after the retention sweep', () => {
		expect(messageAuthorName({ authorName: null, authorNameRemoved: true }, LABELS)).toBe(
			'Nom retiré',
		)
	})

	it('reads « Compte supprimé » for a deleted account, or a Message cached before', () => {
		expect(messageAuthorName({ authorName: null, authorNameRemoved: false }, LABELS)).toBe(
			'Compte supprimé',
		)
		expect(messageAuthorName({ authorName: null }, LABELS)).toBe('Compte supprimé')
	})
})
