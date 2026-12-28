import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { ServerSwitchScreen } from './ServerSwitchScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)
jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ profile: { apiUrl: 'https://api.faufil.app' } }),
}))
const mockSwitch = { checking: false, failure: null as string | null, confirm: jest.fn() }
jest.mock('../hooks/useJoinLinkServerSwitch', () => ({
	useJoinLinkServerSwitch: () => mockSwitch,
}))

const request = {
	link: { joinLinkId: 'abc', serverUrl: 'https://api.secours-du-val.example' },
	server: {
		profileId: 'custom' as const,
		address: 'https://api.secours-du-val.example',
		apiUrl: 'https://api.secours-du-val.example',
		host: 'api.secours-du-val.example',
	},
}

function render(hasSession: boolean, onCancel = jest.fn()) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={createI18nInstance('fr')}>
				<ServerSwitchScreen request={request} hasSession={hasSession} onCancel={onCancel} />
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

describe('ServerSwitchScreen', () => {
	it('shows the host and asks before switching', () => {
		const { texts } = render(false)
		expect(texts).toContain('Changer de serveur ?')
		expect(texts).toContain('api.secours-du-val.example')
		expect(texts).toContain('Continuer')
		expect(texts.some((text) => text.includes('déconnecté'))).toBe(false)
	})

	it('says which server the person leaves when signed in', () => {
		const { texts } = render(true)
		expect(texts).toContain('Votre session sur api.faufil.app sera fermée.')
	})

	it('offers a retry when the server did not answer', () => {
		mockSwitch.failure = 'unreachable'
		const { texts } = render(false)
		expect(texts).toContain('Réessayer')
	})

	it('refuses while tracking', () => {
		mockSwitch.failure = 'tracking'
		const { texts } = render(false)
		expect(texts).toContain('Arrêtez le suivi avant de changer de serveur.')
	})

	it('cancels without switching', () => {
		const onCancel = jest.fn()
		const { renderer } = render(false, onCancel)
		const buttons = renderer.root.findAllByType(TouchableOpacity)
		act(() => buttons[buttons.length - 1].props.onPress())
		expect(onCancel).toHaveBeenCalled()
		expect(mockSwitch.confirm).not.toHaveBeenCalled()
	})
})
