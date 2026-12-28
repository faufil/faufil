import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { AccountSwitchScreen } from './AccountSwitchScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
const mockSwitch = { checking: false, failure: null as string | null, confirm: jest.fn() }
jest.mock('../hooks/useMagicLinkAccountSwitch', () => ({
	useMagicLinkAccountSwitch: () => mockSwitch,
}))

function render(decline = jest.fn()) {
	const accountSwitch = {
		pending: true,
		decline,
		hold: jest.fn(),
		accept: jest.fn(),
		abandon: jest.fn(),
	}
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={createI18nInstance('fr')}>
				<AccountSwitchScreen
					currentEmail="lea@secours-du-val.example"
					accountSwitch={accountSwitch}
				/>
			</I18nextProvider>,
		)
	})
	const texts = renderer.root
		.findAllByType(Text)
		.map((node) => [node.props.children].flat().join(''))
	return { renderer, texts }
}

beforeEach(() => {
	mockSwitch.failure = null
	mockSwitch.confirm.mockClear()
})

describe('AccountSwitchScreen', () => {
	it('says the phone will change account, and which session ends', () => {
		const { texts } = render()
		expect(texts).toContain('Changer de compte ?')
		expect(texts).toContain(
			'La session de lea@secours-du-val.example sera fermée sur ce téléphone.',
		)
		expect(texts).toContain('Changer de compte')
	})

	it('explains the refusal during tracking or a Sortie en solo', () => {
		mockSwitch.failure = 'activity'
		const { texts } = render()
		expect(texts).toContain('Arrêtez le suivi ou la Sortie en solo avant de changer de compte.')
	})

	it('cancels without switching', () => {
		const onCancel = jest.fn()
		const { renderer } = render(onCancel)
		const buttons = renderer.root.findAllByType(TouchableOpacity)
		act(() => buttons[buttons.length - 1].props.onPress())
		expect(onCancel).toHaveBeenCalledTimes(1)
		expect(mockSwitch.confirm).not.toHaveBeenCalled()
	})
})
