import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { MessageGroup } from '../lib/message-timeline'
import { MessageBubbleGroup } from './MessageBubbleGroup'

function group(quote: { author: string; text: string } | null): MessageGroup {
	return {
		type: 'group',
		key: 'g1',
		senderKind: 'pc',
		senderName: '',
		senderKey: '',
		senderImage: null,
		senderContext: null,
		items: [
			{
				kind: 'message',
				id: 'r1',
				text: 'Oui, passez par la rue Mazenod.',
				createdAt: new Date('2026-12-22T10:24:00Z'),
				urgent: false,
				senderKind: 'pc',
				authorName: 'Marie',
				authorKey: 'author-1',
				authorImage: null,
				authorContext: null,
				organizationPill: null,
				canReply: true,
				quote,
			},
		],
	}
}

async function render(quote: { author: string; text: string } | null) {
	const i18n = createI18nInstance('fr')
	let renderer: TestRenderer.ReactTestRenderer | undefined
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(MessageBubbleGroup, {
					group: group(quote),
					language: 'fr',
					onReply: jest.fn(),
					onDismissQueued: jest.fn(),
					onRetryQueued: jest.fn(),
				}),
			),
		)
	})
	return renderer as TestRenderer.ReactTestRenderer
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root
		.findAll((node) => typeof node.props.children === 'string')
		.map((node) => node.props.children as string)
}

// A reply sent from the PC shows the message it answers inside its bubble.
describe('MessageBubbleGroup, quoted message', () => {
	it('shows the quote above the reply text', async () => {
		const renderer = await render({ author: 'Vous', text: 'On fait demi-tour ?' })
		expect(renderer.root.findAllByProps({ testID: 'message-quote' }).length).toBeGreaterThan(0)
		const all = texts(renderer)
		expect(all).toContain('Vous')
		expect(all).toContain('On fait demi-tour ?')
		expect(all.indexOf('On fait demi-tour ?')).toBeLessThan(
			all.indexOf('Oui, passez par la rue Mazenod.'),
		)
	})

	it('shows no quote on a message that answers nothing', async () => {
		const renderer = await render(null)
		expect(renderer.root.findAllByProps({ testID: 'message-quote' })).toHaveLength(0)
	})
})
