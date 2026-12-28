import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { WipeLocalDataSheet } from './WipeLocalDataSheet'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) {
		const renderer = activeRenderer
		await act(async () => renderer.unmount())
	}
	activeRenderer = null
})

async function renderSheet(
	overrides: {
		onConfirm?: () => Promise<void>
		onClose?: () => void
		scheme?: ColorScheme
	} = {},
) {
	const onConfirm = overrides.onConfirm ?? jest.fn().mockResolvedValue(undefined)
	const onClose = overrides.onClose ?? jest.fn()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				overrides.scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(WipeLocalDataSheet, { visible: true, onClose, onConfirm }),
				),
			),
		)
	})
	activeRenderer = renderer
	return { renderer, onConfirm, onClose }
}

function submitButton(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByProps({ accessibilityLabel: 'Effacer et me déconnecter' })
}

// The confirmation must name what's destroyed rather than warn
// that "something" will be. Positions were the ticket's opening trap; messages and
// status changes are the two the outbox generalisation added and a stale
// confirmation would silently omit.
describe('WipeLocalDataSheet', () => {
	it('names unsent positions, messages, and status changes as what gets destroyed', async () => {
		const { renderer } = await renderSheet()
		const text = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
			.join(' | ')

		expect(text).toContain('position')
		expect(text).toContain('message')
		expect(text).toContain('statut')
	})

	it('calls onConfirm when the destructive button is pressed', async () => {
		const { renderer, onConfirm } = await renderSheet()

		await act(async () => {
			await submitButton(renderer).props.onPress()
		})

		expect(onConfirm).toHaveBeenCalled()
	})

	it('reports a failure without pretending the wipe happened', async () => {
		const { renderer } = await renderSheet({
			onConfirm: jest.fn().mockRejectedValue(new Error('boom')),
		})

		await act(async () => {
			await submitButton(renderer).props.onPress()
		})

		const text = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
			.join(' | ')
		expect(text).toContain('échoué')
	})

	it('closes on cancel without calling onConfirm', async () => {
		const { renderer, onConfirm, onClose } = await renderSheet()

		const cancel = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === undefined)
		await act(async () => {
			cancel?.props.onPress()
		})

		expect(onClose).toHaveBeenCalled()
		expect(onConfirm).not.toHaveBeenCalled()
	})
})

describe('WipeLocalDataSheet, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = (await renderSheet({ scheme: 'dark' })).renderer
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
