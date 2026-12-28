import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { LanguagePicker } from './LanguagePicker'

const mockPersistLanguage = jest.fn().mockResolvedValue(undefined)
jest.mock('../lib/language', () => ({
	persistLanguage: (language: string) => mockPersistLanguage(language),
}))

beforeEach(() => {
	jest.clearAllMocks()
})

async function renderPicker(initialLanguage: 'fr' | 'en' = 'fr') {
	const i18n = createI18nInstance(initialLanguage)
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={i18n}>
				<LanguagePicker />
			</I18nextProvider>,
		)
	})
	return { renderer, i18n }
}

describe('LanguagePicker', () => {
	it('renders both FR and EN segments', async () => {
		const { renderer } = await renderPicker('fr')

		const json = JSON.stringify(renderer.toJSON())
		expect(json).toContain('FR')
		expect(json).toContain('EN')
	})

	it('switching to EN re-renders i18n-driven text immediately and persists the choice', async () => {
		const { renderer, i18n } = await renderPicker('fr')

		// Accessibility labels are translated in the *current* UI language, same
		// as any other i18n-driven string — starting from French, the EN segment
		// is announced as "Anglais", not "English".
		const buttons = renderer.root.findAllByType(TouchableOpacity)
		const enButton = buttons.find((button) => button.props.accessibilityLabel === 'Anglais')
		expect(enButton).toBeDefined()

		await act(async () => {
			await enButton?.props.onPress()
		})

		expect(i18n.language).toBe('en')
		expect(mockPersistLanguage).toHaveBeenCalledWith('en')
	})

	it('does not re-persist or re-trigger a language change when tapping the already-selected segment', async () => {
		const { renderer } = await renderPicker('fr')

		const buttons = renderer.root.findAllByType(TouchableOpacity)
		const frButton = buttons.find((button) => button.props.accessibilityLabel === 'Français')

		await act(async () => {
			await frButton?.props.onPress()
		})

		expect(mockPersistLanguage).not.toHaveBeenCalled()
	})
})
