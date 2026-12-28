import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { ThemePreference } from '../lib/theme-preference'
import { DisplaySettingsCard } from './DisplaySettingsCard'

const mockSetPreference = jest.fn()
let mockPreference: ThemePreference = 'system'
jest.mock('../theme/AppearanceProvider', () => ({
	useThemePreference: () => ({ preference: mockPreference, setPreference: mockSetPreference }),
}))

function render() {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={createI18nInstance('fr')}>
				<DisplaySettingsCard />
			</I18nextProvider>,
		)
	})
	return renderer
}

function choice(renderer: TestRenderer.ReactTestRenderer, id: ThemePreference) {
	return renderer.root.find(
		(node) => node.props.testID === `theme-choice-${id}` && node.props.onPress,
	)
}

beforeEach(() => {
	mockPreference = 'system'
	mockSetPreference.mockClear()
})

describe('DisplaySettingsCard', () => {
	it('shows « Affichage », « Thème » and the three choices, « Système » selected', () => {
		const renderer = render()
		const text = JSON.stringify(renderer.toJSON())
		for (const label of ['Affichage', 'Thème', 'Système', 'Clair', 'Sombre']) {
			expect(text).toContain(label)
		}
		expect(choice(renderer, 'system').props.accessibilityState).toEqual({ selected: true })
		expect(choice(renderer, 'dark').props.accessibilityState).toEqual({ selected: false })
	})

	it('a tap on another choice sets it, a tap on the selected one does nothing', () => {
		const renderer = render()
		act(() => choice(renderer, 'dark').props.onPress())
		expect(mockSetPreference).toHaveBeenCalledWith('dark')
		mockSetPreference.mockClear()
		act(() => choice(renderer, 'system').props.onPress())
		expect(mockSetPreference).not.toHaveBeenCalled()
	})
})
