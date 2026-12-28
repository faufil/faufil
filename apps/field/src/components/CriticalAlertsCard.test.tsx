import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Platform } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockGetState = jest.fn()
const mockRequest = jest.fn(() => Promise.resolve())
jest.mock('../lib/notifications', () => ({
	getCriticalAlertState: () => mockGetState(),
	requestCriticalAlertPermission: () => mockRequest(),
}))

import { CriticalAlertsCard } from './CriticalAlertsCard'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(I18nextProvider, { i18n }, createElement(CriticalAlertsCard)),
		)
	})
	return renderer
}

describe('CriticalAlertsCard', () => {
	beforeEach(() => jest.clearAllMocks())

	it('renders nothing where the native module cannot answer', async () => {
		mockGetState.mockResolvedValue('unavailable')
		expect((await render()).toJSON()).toBeNull()
	})

	it('says urgent notifications ring, with no action, once granted', async () => {
		mockGetState.mockResolvedValue('granted')
		const renderer = await render()
		expect(renderer.root.findByProps({ testID: 'critical-alerts-state' }).props.children).toBe(
			i18n.t('field.profile.criticalGranted'),
		)
		expect(renderer.root.findAllByProps({ accessibilityRole: 'button' })).toHaveLength(0)
	})

	it('states the refusal and offers the Android Do Not Disturb screen', async () => {
		Platform.OS = 'android'
		mockGetState.mockResolvedValue('denied')
		const renderer = await render()
		expect(renderer.root.findByProps({ testID: 'critical-alerts-state' }).props.children).toBe(
			i18n.t('field.profile.criticalDenied'),
		)
		expect(
			renderer.root.findByProps({ accessibilityLabel: i18n.t('field.profile.criticalAllowDnd') }),
		).toBeTruthy()
	})

	it('asks for the Critical Alerts authorization on iOS before it was decided', async () => {
		Platform.OS = 'ios'
		mockGetState.mockResolvedValue('not-determined')
		const renderer = await render()
		await act(async () => {
			renderer.root
				.findByProps({ accessibilityLabel: i18n.t('field.profile.criticalAllow') })
				.props.onPress()
		})
		expect(mockRequest).toHaveBeenCalledTimes(1)
	})
})
