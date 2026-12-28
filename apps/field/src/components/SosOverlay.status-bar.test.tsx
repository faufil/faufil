import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { StatusBar } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { SosHoldPhase } from '../hooks/useSosHold'
import { AppearanceProvider } from '../theme/AppearanceProvider'
import { SosOverlay } from './SosOverlay'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})
beforeEach(() => jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {}))
afterEach(() => jest.restoreAllMocks())

const tree = (phase: SosHoldPhase) => (
	<AppearanceProvider initialPreference="light">
		<I18nextProvider i18n={i18n}>
			<SosOverlay phase={phase} buttonFrame={null} />
		</I18nextProvider>
	</AppearanceProvider>
)

describe('SOS screen status bar', () => {
	it('shows light icons on the red screen, then the theme colour once it closes', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(tree({ kind: 'idle' }))
		})
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('dark-content')
		act(() => renderer.update(tree({ kind: 'triggered', delivery: 'sent' })))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('light-content')
		act(() => renderer.update(tree({ kind: 'idle' })))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('dark-content')
		act(() => renderer.unmount())
	})
})
