import { resolveMessageQuote } from './message-quote'

const LABELS = {
	self: 'Vous',
	pc: 'Coordinateur',
	deletedAuthor: 'Compte supprimé',
	nameRemoved: 'Nom retiré',
}

function message(overrides: Partial<Parameters<typeof resolveMessageQuote>[0]> & { id: string }) {
	return {
		text: 'RAS',
		authorId: 'u1',
		authorName: 'Robert',
		isDescending: false,
		replyToMessageId: null,
		...overrides,
	}
}

describe('resolveMessageQuote', () => {
	const mine = message({ id: 'm1', authorId: 'me', text: 'On fait demi-tour ?' })
	const fromPc = message({ id: 'm2', authorId: 'u9', authorName: 'Marie', isDescending: true })
	const fromPeer = message({ id: 'm3', authorId: 'u2', authorName: 'Robert', text: 'Bouché' })
	const channel = [mine, fromPc, fromPeer]

	it('shows a PC reply to my message with « Vous » and my text', () => {
		const reply = message({ id: 'r1', isDescending: true, replyToMessageId: 'm1' })
		expect(resolveMessageQuote(reply, channel, 'me', LABELS)).toEqual({
			author: 'Vous',
			text: 'On fait demi-tour ?',
		})
	})

	// The fixed « Coordinateur » is gone: a Coordination message is quoted by name.
	it('names the author of a quoted Coordination message', () => {
		const reply = message({ id: 'r2', replyToMessageId: 'm2' })
		expect(resolveMessageQuote(reply, channel, 'me', LABELS)?.author).toBe('Marie')
	})

	it('names a deleted Coordination author with the deleted-account label', () => {
		const gone = message({ id: 'm4', authorId: null, authorName: null, isDescending: true })
		const reply = message({ id: 'r6', replyToMessageId: 'm4' })
		expect(resolveMessageQuote(reply, [gone, reply], 'me', LABELS)?.author).toBe('Compte supprimé')
	})

	it('names a teammate by name', () => {
		const reply = message({ id: 'r3', replyToMessageId: 'm3' })
		expect(resolveMessageQuote(reply, channel, 'me', LABELS)?.author).toBe('Robert')
	})

	it('shows nothing when the message quotes nothing or the quote is not in this fil', () => {
		expect(resolveMessageQuote(message({ id: 'r4' }), channel, 'me', LABELS)).toBeNull()
		const lost = message({ id: 'r5', replyToMessageId: 'gone' })
		expect(resolveMessageQuote(lost, channel, 'me', LABELS)).toBeNull()
	})
})
