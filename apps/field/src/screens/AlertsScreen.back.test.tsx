import { act } from 'react-test-renderer'

import { installFakeBackHandler } from '../test-utils/fake-back-handler'
import { makeAlert, render, shown } from './AlertsScreen.test-harness'

// Android back on the Alertes tab closes an open detail, and only that.

afterEach(() => jest.restoreAllMocks())

describe('AlertsScreen and Android back', () => {
	it('closes the detail and shows the list again, then lets Back through', async () => {
		const { pressBack } = installFakeBackHandler()
		const { renderer } = await render({ alerts: [makeAlert({ lastLat: null, lastLon: null })] })
		await act(async () => renderer.root.findByProps({ testID: 'alert-row-a1' }).props.onPress())
		expect(shown(renderer, 'alert-detail')).toBe(true)

		let handled = false
		await act(async () => {
			handled = pressBack()
		})

		expect(handled).toBe(true)
		expect(shown(renderer, 'alert-detail')).toBe(false)
		expect(shown(renderer, 'alerts-screen')).toBe(true)
		expect(pressBack()).toBe(false)
		await act(async () => renderer.unmount())
	})

	it('lets Back through on the list', async () => {
		const { pressBack } = installFakeBackHandler()
		const { renderer } = await render()

		expect(pressBack()).toBe(false)
		await act(async () => renderer.unmount())
	})
})
