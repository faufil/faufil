import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { BackHandler } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: jest.fn(() => Promise.resolve(null)),
		setItem: jest.fn(() => Promise.resolve()),
	},
}))

import type { MessageGroup } from '../lib/message-timeline'
import { resetSentWithoutFiles } from '../lib/sent-without-files'
import { fontSize } from '../theme'
import { ScreenTouchRoot } from './HelpTip'
import { MessageBubbleGroup } from './MessageBubbleGroup'

// When a late message was written, under its bubble and in the bubble its time opens.

const receivedAt = new Date(2026, 11, 22, 17, 31)

function group(senderKind: 'self' | 'peer', writtenAt?: Date | null): MessageGroup {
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
				id: 'm1',
				text: 'On est au point de rendez-vous.',
				createdAt: receivedAt,
				urgent: false,
				senderKind,
				authorName: 'Robert',
				authorKey: 'author-1',
				authorImage: null,
				authorContext: null,
				organizationPill: null,
				canReply: senderKind !== 'self',
				attachments: [],
				writtenAt,
			},
		],
	}
}

async function render(messageGroup: MessageGroup, inScreen = false) {
	const i18n = createI18nInstance('fr')
	const bubbles = createElement(MessageBubbleGroup, {
		group: messageGroup,
		language: 'fr',
		onReply: jest.fn(),
		onDismissQueued: jest.fn(),
		onRetryQueued: jest.fn(),
	})
	let renderer: TestRenderer.ReactTestRenderer | undefined
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				inScreen ? createElement(ScreenTouchRoot, { testID: 'screen' }, bubbles) : bubbles,
			),
		)
	})
	return (renderer as TestRenderer.ReactTestRenderer).root
}

function texts(root: TestRenderer.ReactTestInstance): string[] {
	return root
		.findAll((node) => typeof node.type === 'string' && typeof node.props.children === 'string')
		.map((node) => node.props.children as string)
}

function lateTime(root: TestRenderer.ReactTestInstance) {
	return root.findAll((node) => node.props.testID === 'message-time-late')
}

function tipBubble(root: TestRenderer.ReactTestInstance) {
	return root.findAll(
		(node) => typeof node.type === 'string' && node.props.testID === 'help-tip-bubble',
	)
}

beforeEach(() => resetSentWithoutFiles())

describe('MessageBubbleGroup, a message that arrived late', () => {
	it('shows when it was written, under a received bubble', async () => {
		const root = await render(group('peer', new Date(2026, 11, 22, 14, 2)))
		expect(texts(root)).toContain('17:31 · Écrit à 14:02')
	})

	it('shows it to its author too, after « Envoyé »', async () => {
		const root = await render(group('self', new Date(2026, 11, 22, 14, 2)))
		expect(texts(root)).toContain('Envoyé · 17:31 · Écrit à 14:02')
	})

	it('adds the day when it was written the day before', async () => {
		const root = await render(group('peer', new Date(2026, 11, 21, 23, 50)))
		expect(texts(root)).toContain('17:31 · Écrit le 21/12 à 23:50')
	})

	it('opens both times on a touch of the time, and closes on a second touch', async () => {
		const root = await render(group('peer', new Date(2026, 11, 22, 14, 2)))
		const [time] = lateTime(root)
		await act(async () => time.props.onPress())
		expect(tipBubble(root)).toHaveLength(1)
		expect(texts(root)).toContain('Écrit à 14:02\nReçu à 17:31')
		await act(async () => time.props.onPress())
		expect(tipBubble(root)).toHaveLength(0)
	})

	it('closes on a touch anywhere else on the screen', async () => {
		const root = await render(group('peer', new Date(2026, 11, 22, 14, 2)), true)
		await act(async () => lateTime(root)[0].props.onPress())
		expect(tipBubble(root)).toHaveLength(1)
		const screen = root.find(
			(node) => typeof node.type === 'string' && node.props.testID === 'screen',
		)
		await act(async () => screen.props.onTouchStart())
		expect(tipBubble(root)).toHaveLength(0)
	})

	it('closes on Android Back', async () => {
		let onBack: (() => boolean) | undefined
		const spy = jest
			.spyOn(BackHandler, 'addEventListener')
			.mockImplementation((_event, handler) => {
				onBack = handler as () => boolean
				return { remove: jest.fn() }
			})
		const root = await render(group('peer', new Date(2026, 11, 22, 14, 2)))
		await act(async () => lateTime(root)[0].props.onPress())
		expect(tipBubble(root)).toHaveLength(1)
		await act(async () => {
			expect(onBack?.()).toBe(true)
		})
		expect(tipBubble(root)).toHaveLength(0)
		spy.mockRestore()
	})

	it('gives the time a touch area of at least 44 px', async () => {
		const root = await render(group('peer', new Date(2026, 11, 22, 14, 2)))
		const { hitSlop } = lateTime(root)[0].props
		expect(hitSlop.top + hitSlop.bottom + fontSize.xs).toBeGreaterThanOrEqual(44)
	})

	it('leaves the time as it is, and not touchable, under 2 minutes of gap', async () => {
		const root = await render(group('peer', new Date(2026, 11, 22, 17, 30)))
		expect(texts(root)).toContain('17:31')
		expect(lateTime(root)).toHaveLength(0)
	})

	it('works as before with an instance that sends no writing time', async () => {
		for (const senderKind of ['peer', 'self'] as const) {
			const root = await render(group(senderKind, undefined))
			expect(texts(root)).toContain(senderKind === 'self' ? 'Envoyé · 17:31' : '17:31')
			expect(lateTime(root)).toHaveLength(0)
		}
	})
})
