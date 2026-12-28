import { ScrollView, Text, TouchableOpacity } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import {
	mockOnPauseNow,
	mockState,
	openRow,
	renderProfileScreen,
} from './ProfileScreen.test-harness'

function findPauseButton(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((node) =>
			node
				.findAllByType(Text)
				.some((textNode) => textNode.props.children === 'Mettre le suivi en pause'),
		)
}

function texts(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

// Offline, « Moi » said "Sera envoyé au retour du réseau" and « Plus » nothing.
describe('ProfileScreen pause without a server', () => {
	it('says the pause will be sent when the network is back, as « Moi » does', async () => {
		mockOnPauseNow.mockReturnValueOnce(Promise.resolve({ kind: 'queued', accepted: true }))
		const renderer = await renderProfileScreen()

		await act(async () => {
			findPauseButton(renderer)?.props.onPress()
			await Promise.resolve()
		})

		expect(texts(renderer)).toContain('Sera envoyé au retour du réseau')
	})

	it('says nothing more when the pause reached the server', async () => {
		mockOnPauseNow.mockReturnValueOnce(Promise.resolve({ kind: 'sent' }))
		const renderer = await renderProfileScreen()

		await act(async () => {
			findPauseButton(renderer)?.props.onPress()
			await Promise.resolve()
		})

		expect(texts(renderer)).not.toContain('Sera envoyé au retour du réseau')
	})

	it('shows on the row that the pause waits while it is queued', async () => {
		mockState.pauseQueued = true
		const renderer = await renderProfileScreen()

		expect(findPauseButton(renderer)).toBeDefined()
		expect(texts(renderer)).toContain('Sera envoyé au retour du réseau')
		expect(texts(renderer)).not.toContain('Coupe le GPS ; le Moyen devient indisponible.')
	})
})

// The sheets' Modal is still a React child of this page, and a ScrollView's tap
// capture runs for every ancestor: left at `never`, the page ate the first tap on
// « Envoyer » in « Signaler un problème » to close the keyboard.
describe('ProfileScreen sheets with the keyboard open', () => {
	it('lets a sheet button take the first tap', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Signaler un problème')
		const scrollViews = renderer.root.findAllByType(ScrollView)
		expect(scrollViews).toHaveLength(2)
		for (const scrollView of scrollViews) {
			expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled')
		}
	})
})
