// Imported first so its AsyncStorage mock registers before anything requires the real module.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

import type { MessageAttachment } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { StyleSheet, View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { MessageGroup } from '../lib/message-timeline'
import { recordSentWithoutFiles, resetSentWithoutFiles } from '../lib/sent-without-files'
import { type ServerProfileContextValue, ServerProfileProvider } from '../lib/server-profile'
import { type ColorScheme, themeColors } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { AttachMenuSheet } from './AttachMenuSheet'
import { AttachmentImageViewer } from './AttachmentImageViewer'
import { AttachmentRetry } from './AttachmentRetry'
import { ComposerFiles } from './ComposerFiles'
import { MessageBubbleGroup } from './MessageBubbleGroup'

// The parts of Messages that MessagesScreen.test.tsx does not reach on its own:
// files in both bubbles, a quote, the organization pill, a refused queued message, the
// composer's files and attach menu, the photo viewer.

const createdAt = new Date(2026, 11, 22, 10, 22)
const i18n = createI18nInstance('fr')
const serverProfile = {
	profile: { apiUrl: 'https://api.example.org', requestOrigin: 'https://app.example.org' },
} as ServerProfileContextValue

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

const pdf = file('7', { mimeType: 'application/pdf', name: 'plan.pdf', width: null, height: null })
const photos = ['1', '2', '3', '4', '5', '6'].map((id) => file(id))

function message(senderKind: 'self' | 'peer', id: string): MessageGroup['items'][number] {
	return {
		kind: 'message',
		id,
		text: 'Arbre sur la route, on contourne par le nord.',
		createdAt,
		urgent: id.endsWith('urgent'),
		senderKind,
		authorName: 'Robert',
		authorKey: 'author-1',
		authorImage: null,
		authorContext: null,
		organizationPill: 'Secours du Val',
		canReply: senderKind !== 'self',
		quote: { author: 'Vous', text: 'On fait demi-tour ?' },
		attachments: senderKind === 'self' ? [pdf] : [...photos, pdf, file('8', { removed: true })],
	}
}

const peerGroup: MessageGroup = {
	type: 'group',
	key: 'peer',
	senderKind: 'peer',
	senderName: 'Robert',
	senderKey: 'Robert',
	senderImage: null,
	senderContext: null,
	items: [message('peer', 'p1'), message('peer', 'p2-urgent')],
}

const selfGroup: MessageGroup = {
	type: 'group',
	key: 'self',
	senderKind: 'self',
	senderName: '',
	senderKey: '',
	senderImage: null,
	senderContext: null,
	items: [
		message('self', 's1'),
		{
			kind: 'queued',
			id: 'q1',
			text: 'Point tenu, hors réseau',
			createdAt,
			urgent: false,
			status: 'failed',
			failureMessageKey: null,
			files: [
				{ id: 'f1', uri: 'file:///photo.jpg', mimeType: 'image/jpeg', name: 'photo.jpg' },
				{ id: 'f2', uri: 'file:///plan.pdf', mimeType: 'application/pdf', name: 'plan.pdf' },
			],
		},
	],
}

const groupProps = {
	language: 'fr',
	onReply: jest.fn(),
	onDismissQueued: jest.fn(),
	onRetryQueued: jest.fn(),
}

let mounted: TestRenderer.ReactTestRenderer | null = null

async function render(scheme: ColorScheme | undefined, tree: ReactElement) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<ServerProfileProvider value={serverProfile}>
					<I18nextProvider i18n={i18n}>
						<View>{tree}</View>
					</I18nextProvider>
				</ServerProfileProvider>,
			),
		)
	})
	mounted = renderer
	return renderer
}

beforeEach(async () => {
	clearMockAsyncStorage()
	resetSentWithoutFiles()
	await recordSentWithoutFiles('s1', ['image'])
})

afterEach(() => {
	act(() => mounted?.unmount())
	mounted = null
})

describe('Messages, dark theme', () => {
	it('paints the bubbles of both sides with dark colors only', async () => {
		const renderer = await render(
			'dark',
			<>
				<MessageBubbleGroup group={peerGroup} {...groupProps} />
				<MessageBubbleGroup group={selfGroup} {...groupProps} />
			</>,
		)
		expect(renderer.root.findAllByProps({ testID: 'message-quote' }).length).toBeGreaterThan(0)
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})

	it('keeps the own bubble green under light text', async () => {
		const renderer = await render('dark', <MessageBubbleGroup group={selfGroup} {...groupProps} />)
		const bubble = renderer.root.findByProps({ testID: 'message-card-s1' })
		expect(bubble.props.style).toContainEqual(
			expect.objectContaining({ backgroundColor: themeColors.dark.selfBubble }),
		)
	})

	it('paints the composer files and the attach menu with dark colors only', async () => {
		const renderer = await render(
			'dark',
			<>
				<ComposerFiles
					files={[
						{ id: 'd1', uri: 'file:///a.jpg', mimeType: 'image/jpeg', name: 'a.jpg', size: 1 },
						{ id: 'd2', uri: 'file:///b.pdf', mimeType: 'application/pdf', name: 'b.pdf', size: 1 },
					]}
					refused={[{ id: 'r1', name: 'c.exe', reason: 'type' }]}
					cameraDenied
					onRemove={jest.fn()}
				/>
				<AttachMenuSheet visible onClose={jest.fn()} onPick={jest.fn()} />
			</>,
		)
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})

	it('keeps the photo viewer black, with light controls', async () => {
		const renderer = await render(
			'dark',
			<>
				<AttachmentImageViewer images={photos} initialIndex={0} label="Photo" onClose={jest.fn()} />
				<AttachmentRetry reason="offline" onRetry={jest.fn()} inverted />
				<AttachmentRetry reason="gone" onRetry={jest.fn()} />
			</>,
		)
		expect(lightOnlyColors(renderer.root)).toEqual([])
		const painted = renderer.root
			.findAll((node) => typeof node.type === 'string')
			.map((node) => StyleSheet.flatten(node.props.style)?.backgroundColor)
		expect(painted).toContain(themeColors.dark.scrim)
	})
})
