import type { MessageAttachment } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { MessageGroup } from '../lib/message-timeline'
import { type ServerProfileContextValue, ServerProfileProvider } from '../lib/server-profile'
import { MessageBubbleGroup } from './MessageBubbleGroup'

const createdAt = new Date(2026, 11, 22, 10, 22)

function file(id: string, overrides: Partial<MessageAttachment> = {}): MessageAttachment {
	return {
		id: `00000000-0000-4000-8000-00000000000${id}`,
		mimeType: 'image/webp',
		size: 80_000,
		name: `photo-${id}.jpg`,
		width: 512,
		height: 384,
		removed: false,
		...overrides,
	}
}

function group(text: string, attachments: MessageAttachment[]): MessageGroup {
	return {
		type: 'group',
		key: 'g1',
		senderKind: 'peer',
		senderName: 'Robert',
		senderKey: 'Robert',
		senderImage: null,
		senderContext: null,
		items: [
			{
				kind: 'message',
				id: 'm1',
				text,
				createdAt,
				urgent: false,
				senderKind: 'peer',
				authorName: 'Robert',
				authorKey: 'author-1',
				authorImage: null,
				authorContext: null,
				organizationPill: null,
				canReply: true,
				attachments,
			},
		],
	}
}

const serverProfile = {
	profile: { apiUrl: 'https://api.example.org', requestOrigin: 'https://app.example.org' },
} as ServerProfileContextValue

async function render(text: string, attachments: MessageAttachment[]) {
	const i18n = createI18nInstance('fr')
	let renderer: TestRenderer.ReactTestRenderer | undefined
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				ServerProfileProvider,
				{ value: serverProfile },
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(MessageBubbleGroup, {
						group: group(text, attachments),
						language: 'fr',
						onReply: jest.fn(),
						onDismissQueued: jest.fn(),
						onRetryQueued: jest.fn(),
					}),
				),
			),
		)
	})
	return renderer as TestRenderer.ReactTestRenderer
}

// Host nodes only: a composite and the View it renders carry the same label.
function labels(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root
		.findAll(
			(node) => typeof node.type === 'string' && typeof node.props.accessibilityLabel === 'string',
		)
		.map((node) => node.props.accessibilityLabel as string)
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root
		.findAll((node) => typeof node.props.children === 'string')
		.map((node) => node.props.children as string)
}

describe('MessageBubbleGroup, files of a Message', () => {
	it('names every photo for the screen reader, and counts the hidden ones', async () => {
		const photos = ['1', '2', '3', '4', '5', '6'].map((id) => file(id))
		const renderer = await render('', photos)
		const all = labels(renderer)
		expect(all.filter((label) => label.startsWith('Photo de Robert, 10:22'))).toHaveLength(4)
		expect(all).toContain('Photo de Robert, 10:22, 2 autres photos')
		expect(texts(renderer)).toContain('+2')
	})

	it('names a PDF with its size, and draws no empty text line', async () => {
		const plan = file('7', {
			mimeType: 'application/pdf',
			name: 'plan.pdf',
			size: 340 * 1024,
			width: null,
			height: null,
		})
		const renderer = await render('', [plan])
		expect(labels(renderer)).toContain('PDF plan.pdf, 340 Ko, de Robert, 10:22')
		expect(texts(renderer)).not.toContain('')
	})

	it('says « Image retirée » and « Document retiré » in place of a removed file', async () => {
		const renderer = await render('Voir pièces', [
			file('8', { removed: true, name: null }),
			file('9', { removed: true, name: null, mimeType: 'application/pdf' }),
		])
		const all = texts(renderer)
		expect(all).toContain('Image retirée')
		expect(all).toContain('Document retiré')
		expect(all).toContain('Voir pièces')
	})
})
