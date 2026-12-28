import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { DeletePoiConfirmSheet } from './DeletePoiConfirmSheet'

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
		feedbackKey?: string | null
		isPending?: boolean
	} = {},
) {
	const onConfirm = jest.fn()
	const onCancel = jest.fn()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(DeletePoiConfirmSheet, {
					poi: { name: 'Poste de secours' },
					isPending: overrides.isPending ?? false,
					feedbackKey: overrides.feedbackKey ?? null,
					onConfirm,
					onCancel,
				}),
			),
		)
	})
	activeRenderer = renderer
	return { renderer, onConfirm, onCancel }
}

// The confirm sheet used to have no way to say "no Liaison" or "the server
// refused": a `poi.delete` fired offline used to sit pending until the Liaison came
// back, then execute in silence, the sheet long since dismissed. `feedbackKey` is
// MapScreen's own `runLiaisonGatedAction` verdict, rendered here exactly like
// ChangeAssetConfirmView's own feedback line.
describe('DeletePoiConfirmSheet feedback', () => {
	it('renders no feedback line by default', async () => {
		const { renderer } = await renderSheet()

		const texts = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
		expect(texts).not.toContain(
			'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
		)
	})

	it('renders the offline feedback line when passed', async () => {
		const { renderer } = await renderSheet({ feedbackKey: 'field.poiDelete.offlineCannotDelete' })

		const texts = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
		expect(texts).toContain(
			'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
		)
	})

	it('renders the failure feedback line when passed', async () => {
		const { renderer } = await renderSheet({ feedbackKey: 'field.poiDelete.failed' })

		const texts = renderer.root
			.findAllByType(Text)
			.map((node) => node.props.children)
			.filter((child): child is string => typeof child === 'string')
		expect(texts).toContain('La suppression a échoué. Réessayez.')
	})
})
