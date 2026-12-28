import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { ComposerQuote } from './ComposerQuote'

// « Réponse à » above the field said nothing of whom it answered.
it.each([
	['fr', 'Réponse à Rose Amblard'],
	['en', 'Replying to Rose Amblard'],
] as const)('names the author of the quoted message (%s)', async (language, label) => {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n: createI18nInstance(language) },
				createElement(ComposerQuote, {
					quote: { text: 'Point de rendez-vous', author: 'Rose Amblard' },
					onClear: () => {},
				}),
			),
		)
	})
	const texts = renderer.root
		.findAllByType(Text)
		.map((node) => [node.props.children].flat().join(''))
	expect(texts).toContain(label)
	await act(async () => renderer.unmount())
})
