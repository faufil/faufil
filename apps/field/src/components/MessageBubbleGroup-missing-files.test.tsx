import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: jest.fn(() => Promise.resolve(null)),
		setItem: jest.fn(() => Promise.resolve()),
	},
}))

import type { MessageGroup } from '../lib/message-timeline'
import { recordSentWithoutFiles, resetSentWithoutFiles } from '../lib/sent-without-files'
import { MessageBubbleGroup } from './MessageBubbleGroup'

const createdAt = new Date(2026, 11, 22, 10, 42)

function group(senderKind: 'self' | 'peer', id = 'm1'): MessageGroup {
	return {
		type: 'group',
		key: 'g1',
		senderKind,
		senderName: senderKind === 'peer' ? 'Robert' : '',
		senderKey: senderKind === 'peer' ? 'Robert' : '',
		senderImage: null,
		senderContext: null,
		items: [
			{
				kind: 'message',
				id,
				text: 'Arbre sur la route, on contourne par le nord.',
				createdAt,
				urgent: false,
				senderKind,
				authorName: 'Robert',
				authorKey: 'author-1',
				authorImage: null,
				authorContext: null,
				organizationPill: null,
				canReply: senderKind !== 'self',
				attachments: [],
			},
		],
	}
}

async function texts(messageGroup: MessageGroup): Promise<string[]> {
	const i18n = createI18nInstance('fr')
	let renderer: TestRenderer.ReactTestRenderer | undefined
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(MessageBubbleGroup, {
					group: messageGroup,
					language: 'fr',
					onReply: jest.fn(),
					onDismissQueued: jest.fn(),
					onRetryQueued: jest.fn(),
				}),
			),
		)
	})
	return (renderer as TestRenderer.ReactTestRenderer).root
		.findAll((node) => typeof node.type === 'string' && typeof node.props.children === 'string')
		.map((node) => node.props.children as string)
}

beforeEach(() => resetSentWithoutFiles())

describe('MessageBubbleGroup, a message sent without its file', () => {
	it('tells its author the photo did not leave', async () => {
		await recordSentWithoutFiles('m1', ['image'])
		const all = await texts(group('self'))
		expect(all).toContain('Photo non envoyée, plus de place')
		expect(all).toContain('Envoyé sans la photo · 10:42')
	})

	it('names a PDF, and counts several files', async () => {
		await recordSentWithoutFiles('m1', ['pdf'])
		await recordSentWithoutFiles('m2', ['image', 'pdf'])
		expect(await texts(group('self'))).toContain('Envoyé sans le document · 10:42')
		const many = await texts(group('self', 'm2'))
		expect(many).toContain('Envoyé sans 2 fichiers · 10:42')
		expect(many).toContain('Document non envoyé, plus de place')
	})

	it('says a plain « Envoyé » for a message that left whole', async () => {
		const all = await texts(group('self'))
		expect(all).toContain('Envoyé · 10:42')
		expect(all.some((text) => text.includes('plus de place'))).toBe(false)
	})

	it('shows nothing of it outside its author’s own bubble', async () => {
		await recordSentWithoutFiles('m1', ['image'])
		const all = await texts(group('peer'))
		expect(all.some((text) => text.includes('plus de place'))).toBe(false)
	})
})
