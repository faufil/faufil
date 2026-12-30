import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { SendPill as SendPillState } from '../lib/sends'
import { SendPill } from './SendPill'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(pill: SendPillState) {
	const onPress = jest.fn()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(SendPill, { pill, operationName: 'Veille du massif', onPress }),
			),
		)
	})
	const label = renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.join('')
	const icons = renderer.root
		.findAll((node) => typeof node.type === 'string' && /^send-channel-/.test(node.props.testID))
		.map((node) => node.props.testID)
	return { renderer, label, icons, onPress }
}

describe('SendPill', () => {
	it('rests on the Operation name, beside the channel in use', async () => {
		const { label, icons } = await render({ kind: 'idle', channel: 'cellular' })
		expect(label).toBe('Veille du massif')
		expect(icons).toEqual(['send-channel-cellular'])
	})

	it('says how a send goes, then « Reçu », in words and not by color alone', async () => {
		expect((await render({ kind: 'sending', channel: 'wifi' })).label).toBe('Envoi en Wi-Fi')
		expect((await render({ kind: 'received', channel: 'wifi' })).label).toBe('Reçu')
	})

	it('counts what waits, with the no-network icon', async () => {
		const { label, icons } = await render({ kind: 'waiting', count: 3, channel: 'offline' })
		expect(label).toBe('3 envois en attente')
		expect(icons).toEqual(['send-channel-offline'])
		const one = await render({ kind: 'waiting', count: 1, channel: 'offline' })
		expect(one.label).toBe('1 envoi en attente')
	})

	it('does not show « no network » when only the server is out of reach', async () => {
		const { icons } = await render({ kind: 'waiting', count: 2, channel: 'wifi' })
		expect(icons).toEqual(['send-channel-wifi'])
	})

	it('opens « Envois », and says so to a screen reader', async () => {
		const { renderer, onPress } = await render({ kind: 'idle', channel: 'wifi' })
		const button = renderer.root.findAll(
			(node) => typeof node.type === 'string' && node.props.testID === 'send-pill',
		)[0]
		expect(button?.props.accessibilityLabel).toBe('Veille du massif. Ouvrir les envois')
		await act(() =>
			renderer.root
				.findByProps({ testID: 'send-pill', accessibilityRole: 'button' })
				.props.onPress(),
		)
		expect(onPress).toHaveBeenCalled()
	})
})
