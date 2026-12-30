import { toSentTimelineItem } from './message-timeline-items'

const LABELS = {
	self: 'Vous',
	pc: 'la Coordo',
	deletedAuthor: 'Compte supprimé',
	nameRemoved: 'Nom retiré',
}

function message(overrides: Partial<Parameters<typeof toSentTimelineItem>[0]> = {}) {
	return {
		id: 'm1',
		text: 'RAS',
		createdAt: '2026-12-22T10:00:00.000Z',
		urgent: false,
		authorId: 'u2',
		authorName: 'Robert',
		isDescending: false,
		targetType: 'operation',
		replyToMessageId: null,
		...overrides,
	}
}

function context(overrides: Partial<Parameters<typeof toSentTimelineItem>[1]> = {}) {
	return {
		selfId: 'me',
		canReply: true,
		channelMessages: [],
		organizationPill: 'Secours du Val',
		labels: LABELS,
		...overrides,
	}
}

// Who signs a bubble: the name, then « la Coordo » or the author's Moyen.
describe('toSentTimelineItem, the signature', () => {
	const assetNames = new Map([['asset-guet', 'Guet Pas de Bret']])

	it('follows a Coordination author with « la Coordo », with their photo', () => {
		const photo = 'https://api.faufil.app/api/uploads/files/claire.webp'
		const item = toSentTimelineItem(
			message({ authorName: 'Claire Vernet', authorImage: photo, isDescending: true }),
			context({ assetNames }),
		)
		expect(item).toMatchObject({
			authorName: 'Claire Vernet',
			authorContext: 'la Coordo',
			authorImage: photo,
		})
	})

	it('follows a field author with their Moyen when the phone knows it', () => {
		const item = toSentTimelineItem(
			message({ authorName: 'Rose Amblard', authorAssetId: 'asset-guet' }),
			context({ assetNames }),
		)
		expect(item).toMatchObject({ authorName: 'Rose Amblard', authorContext: 'Guet Pas de Bret' })
	})

	it('leaves the name alone when the Moyen is unknown to the phone', () => {
		const item = toSentTimelineItem(
			message({ authorName: 'Étienne Faure', authorAssetId: 'asset-elsewhere' }),
			context({ assetNames }),
		)
		expect(item.authorContext).toBeNull()
		expect(item.authorImage).toBeNull()
	})

	it('signs a deleted Coordination account « Compte supprimé · la Coordo »', () => {
		const item = toSentTimelineItem(
			message({ authorId: null, authorName: null, isDescending: true }),
			context(),
		)
		expect(item).toMatchObject({ authorName: 'Compte supprimé', authorContext: 'la Coordo' })
	})

	it('keys a bubble on the author id, not the name', () => {
		const a = toSentTimelineItem(message({ authorId: 'u7', authorName: 'Claire' }), context())
		const b = toSentTimelineItem(message({ authorId: 'u8', authorName: 'Claire' }), context())
		expect(a.authorKey).not.toBe(b.authorKey)
	})
})
