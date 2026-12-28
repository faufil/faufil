import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Linking } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { MyDataRow, coordinationProfileUrl } from './MyDataRow'

const i18n = createI18nInstance('fr')

jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({
		profile: { id: 'custom', requestOrigin: 'https://coordination.exemple.org/' },
	}),
}))

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

// The App Terrain sends the person to the Profil page of her instance's App
// Coordination, where « Mes données » is downloaded.
describe('MyDataRow', () => {
	it('builds the Profil address from the web origin', () => {
		const production = { id: 'production' as const, requestOrigin: 'https://faufil.app' }
		expect(coordinationProfileUrl(production)).toBe('https://faufil.app/profile')
		expect(coordinationProfileUrl({ id: 'custom', requestOrigin: 'https://ex.org//' })).toBe(
			'https://ex.org/profile',
		)
	})

	it('has no address to open on an off-grid box, whose web origin is a stand-in', () => {
		const offgrid = { id: 'offgrid' as const, requestOrigin: 'http://localhost:5173' }
		expect(coordinationProfileUrl(offgrid)).toBeNull()
	})

	it("opens the instance's Profil page", async () => {
		const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(
				createElement(I18nextProvider, { i18n }, createElement(MyDataRow)),
			)
		})
		await act(async () => {
			renderer.root.findByProps({ accessibilityLabel: 'Télécharger mes données' }).props.onPress()
		})
		expect(openURL).toHaveBeenCalledWith('https://coordination.exemple.org/profile')
		await act(async () => renderer.unmount())
	})
})
