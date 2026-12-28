import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { ServerPickerModal } from './ServerPickerModal'

// A public address in plain HTTP is refused for the "Boîtier local" profile,
// with a message saying what to type instead. Same harness as ServerPickerModal.test.tsx:
// only useServerProfile is faked, the real activation rule stays.
const productionProfile = {
	id: 'production' as const,
	label: 'Production',
	apiUrl: 'https://api.navis.earth',
	requestOrigin: 'https://app.navis.earth',
}
const mockContext = {
	profile: productionProfile,
	availableProfiles: [productionProfile],
	offgridAddress: '',
	localAddress: '',
	customAddress: '',
	setProfile: jest.fn(),
}
jest.mock('../lib/server-profile', () => {
	const actual = jest.requireActual('../lib/server-profile')
	return { ...actual, useServerProfile: () => mockContext }
})

const i18n = createI18nInstance('fr')
const HTTPS_REQUIRED = () => i18n.t('auth.serverOffgridHttpsRequired')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let renderer: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	if (renderer) await act(() => renderer?.unmount())
	renderer = null
	mockContext.setProfile.mockClear()
})

function findTouchable(root: TestRenderer.ReactTestRenderer, label: string) {
	return root.root
		.findAllByType(TouchableOpacity)
		.find((node) => node.findAll((n) => n.props?.children === label).length > 0)
}

async function typeOffgridAddress(address: string) {
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(ServerPickerModal, { visible: true, onClose: jest.fn() }),
			),
		)
	})
	const root = renderer as TestRenderer.ReactTestRenderer
	await act(async () => {
		findTouchable(root, 'Boîtier local')?.props.onPress()
	})
	const input = root.root.findAll(
		(n) => typeof n.props?.onChangeText === 'function' && n.props?.value !== undefined,
	)[0]
	await act(async () => {
		input.props.onChangeText(address)
	})
	return root
}

function hasText(root: TestRenderer.ReactTestRenderer, text: string) {
	return root.root.findAll((n) => n.props?.children === text).length > 0
}

describe('ServerPickerModal, public address in plain HTTP', () => {
	it('refuses it and says what to type instead', async () => {
		const root = await typeOffgridAddress('http://203.0.113.5')
		expect(hasText(root, HTTPS_REQUIRED())).toBe(true)
		await act(async () => {
			findTouchable(root, i18n.t('auth.serverUse'))?.props.onPress()
		})
		expect(mockContext.setProfile).not.toHaveBeenCalled()
	})

	it('accepts a local address in plain HTTP', async () => {
		const root = await typeOffgridAddress('192.168.1.50')
		expect(hasText(root, HTTPS_REQUIRED())).toBe(false)
		await act(async () => {
			findTouchable(root, i18n.t('auth.serverUse'))?.props.onPress()
		})
		expect(mockContext.setProfile).toHaveBeenCalledWith('offgrid', '192.168.1.50')
	})

	it('accepts a public address in HTTPS', async () => {
		const root = await typeOffgridAddress('https://203.0.113.5')
		expect(hasText(root, HTTPS_REQUIRED())).toBe(false)
	})
})
