import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { StyleSheet, Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { AccountIdentityButton } from './AccountIdentityButton'
import { ProfilePhotoSheet } from './ProfilePhotoSheet'

jest.mock('../hooks/useProfilePhoto', () => ({ useProfilePhoto: () => ({}) }))
jest.mock('../lib/attachment-pickers', () => ({}))
jest.mock('../lib/auth-client', () => ({ getAuthToken: () => null }))

const i18n = createI18nInstance('fr')
const PHOTO = 'https://api.faufil.app/api/uploads/files/0f8c7a52-3b1e-4c1d-9a6f-2d4e5b6c7d8e.webp'

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(imageUrl: string | null, scheme?: 'light' | 'dark') {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(AccountIdentityButton, {
						name: 'Marion Peyre',
						email: 'marion@example.org',
						imageUrl,
					}),
				),
			),
		)
	})
	return renderer
}

function texts(renderer: TestRenderer.ReactTestRenderer): unknown[] {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

describe('AccountIdentityButton', () => {
	it('is one button, read as "Modifier la photo de profil", at least 44 px high', async () => {
		const renderer = await render(null)
		const row = renderer.root.findAllByType(TouchableOpacity)[0]
		expect(row.props.accessibilityLabel).toBe('Modifier la photo de profil')
		expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(44)
		await act(async () => renderer.unmount())
	})

	it('says "Ajouter une photo" without a photo and "Modifier la photo" with one', async () => {
		const without = await render(null)
		expect(texts(without)).toContain('Ajouter une photo')
		await act(async () => without.unmount())

		const withPhoto = await render(PHOTO)
		expect(texts(withPhoto)).toContain('Modifier la photo')
		await act(async () => withPhoto.unmount())
	})

	it('opens "Votre photo" on a tap', async () => {
		const renderer = await render(null)
		expect(renderer.root.findAllByType(ProfilePhotoSheet)).toHaveLength(0)
		await act(async () => renderer.root.findAllByType(TouchableOpacity)[0].props.onPress())
		expect(renderer.root.findByType(ProfilePhotoSheet).props.visible).toBe(true)
		await act(async () => renderer.unmount())
	})

	it('uses no light-only colour in the dark theme', async () => {
		const renderer = await render(PHOTO, 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await act(async () => renderer.unmount())
	})
})
