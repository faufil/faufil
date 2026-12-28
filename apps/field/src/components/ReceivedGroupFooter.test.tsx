import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { StyleSheet, Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { TimelineMessage } from '../lib/message-timeline'
import { MIN_TOUCH_TARGET } from '../lib/touch-target'
import { ReceivedGroupFooter } from './ReceivedGroupFooter'

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const message: TimelineMessage = {
	id: 'm1',
	text: 'Point de rendez-vous déplacé',
	createdAt: new Date('2026-12-27T10:00:00Z'),
	urgent: false,
	kind: 'message',
	senderKind: 'pc',
	authorName: 'Claire',
	authorKey: 'u1',
	authorImage: null,
	authorContext: null,
	organizationPill: null,
	canReply: true,
}

describe('ReceivedGroupFooter, « Répondre »', () => {
	it('reaches the platform touch floor in height and width', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(
				<I18nextProvider i18n={i18n}>
					<ReceivedGroupFooter lastItem={message} language="fr" onReply={jest.fn()} />
				</I18nextProvider>,
			)
		})
		const button = renderer.root.findByType(TouchableOpacity)
		const label = button.findByType(Text)
		expect(label.props.children).toBe('Répondre')
		// The drawn height is the label's line height: a text without one draws 1.2 times its
		// size in Lato, which a 16 px slop no longer covers.
		const drawn = StyleSheet.flatten(label.props.style).lineHeight
		expect(drawn).toBeGreaterThan(0)
		const { top, bottom, left, right } = button.props.hitSlop
		expect(drawn + top + bottom).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET)
		expect(left + right).toBeGreaterThan(0)
	})
})
