import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Platform } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

jest.mock('../lib/notifications', () => ({
	getCriticalAlertState: () => Promise.resolve('unsupported'),
	requestCriticalAlertPermission: jest.fn(),
}))

import { CriticalAlertsCard } from './CriticalAlertsCard'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

it('offers no button on an iOS build without the entitlement', async () => {
	Platform.OS = 'ios'
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(I18nextProvider, { i18n }, createElement(CriticalAlertsCard)),
		)
	})
	expect(renderer.root.findByProps({ testID: 'critical-alerts-state' }).props.children).toBe(
		i18n.t('field.profile.criticalUnsupported'),
	)
	expect(renderer.root.findAllByProps({ accessibilityRole: 'button' })).toHaveLength(0)
})
