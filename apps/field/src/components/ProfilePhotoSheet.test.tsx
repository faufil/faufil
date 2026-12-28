import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Image, Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { PickOutcome } from '../lib/attachment-pickers'
import type { ProfilePhotoDeps } from '../lib/profile-photo'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { ProfilePhotoSheet } from './ProfilePhotoSheet'

const mockTakePhoto = jest.fn<Promise<PickOutcome>, [number?]>()
const mockChoosePhotos = jest.fn<Promise<PickOutcome>, [number, number?]>()
jest.mock('../lib/attachment-pickers', () => ({
	takePhoto: (side?: number) => mockTakePhoto(side),
	choosePhotos: (limit: number, side?: number) => mockChoosePhotos(limit, side),
}))

let mockDeps: ProfilePhotoDeps
jest.mock('../hooks/useProfilePhoto', () => ({ useProfilePhoto: () => mockDeps }))
jest.mock('../lib/auth-client', () => ({ getAuthToken: () => null }))

const i18n = createI18nInstance('fr')
const PICKED = { uri: 'file:///cache/new.jpg', mimeType: 'image/jpeg', name: 'new.jpg', size: 10 }
const CURRENT = 'https://api.faufil.app/api/uploads/files/0f8c7a52-3b1e-4c1d-9a6f-2d4e5b6c7d8e.webp'
const NEW_URL = 'https://api.faufil.app/api/uploads/files/1a2b3c4d-0000-4000-8000-000000000000.webp'

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let calls: string[]
let activeRenderer: TestRenderer.ReactTestRenderer | null = null

beforeEach(() => {
	calls = []
	mockTakePhoto.mockResolvedValue({ kind: 'picked', files: [PICKED] })
	mockChoosePhotos.mockResolvedValue({ kind: 'picked', files: [PICKED] })
	mockDeps = {
		isOnline: async () => true,
		upload: async () => {
			calls.push('upload')
			return NEW_URL
		},
		setImage: async (image) => {
			calls.push(`setImage:${image}`)
		},
		refreshSession: async () => {
			calls.push('refresh')
		},
	}
})

afterEach(async () => {
	if (activeRenderer) {
		const renderer = activeRenderer
		await act(async () => renderer.unmount())
	}
	activeRenderer = null
})

async function renderSheet(imageUrl: string | null, scheme?: ColorScheme) {
	const onClose = jest.fn()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(ProfilePhotoSheet, {
						visible: true,
						onClose,
						name: 'Marion Peyre',
						imageUrl,
					}),
				),
			),
		)
	})
	activeRenderer = renderer
	return { renderer, onClose }
}

function allText(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.flatMap((node) => node.props.children)
		.filter((child) => typeof child === 'string')
		.join('|')
}

async function tap(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const button = renderer.root
		.findAllByType(TouchableOpacity)
		.find((node) => node.findAllByType(Text).some((text) => text.props.children === label))
	if (!button) throw new Error(`no button "${label}" in ${allText(renderer)}`)
	await act(async () => {
		await button.props.onPress()
	})
}

describe('ProfilePhotoSheet', () => {
	it('offers to take or choose a photo, and nothing to remove, without a photo', async () => {
		const { renderer } = await renderSheet(null)
		const text = allText(renderer)
		expect(text).toContain('Votre photo')
		expect(text).toContain(
			'Elle est visible par les membres de vos organisations et de vos Opérations.',
		)
		expect(text).toContain('Prendre une photo')
		expect(text).toContain('Choisir une photo')
		expect(text).not.toContain('Retirer la photo')
	})

	it('shows the chosen photo and sends nothing before "Enregistrer"', async () => {
		const { renderer, onClose } = await renderSheet(null)
		await tap(renderer, 'Choisir une photo')
		expect(mockChoosePhotos).toHaveBeenCalledWith(1, 1024)
		const preview = renderer.root.findAllByType(Image).map((node) => node.props.source)
		expect(preview).toContainEqual({ uri: PICKED.uri })
		expect(allText(renderer)).toContain('Changer de photo')
		expect(calls).toEqual([])

		await tap(renderer, 'Enregistrer')
		expect(calls).toEqual(['upload', `setImage:${NEW_URL}`, 'refresh'])
		expect(onClose).toHaveBeenCalled()
	})

	it('takes a photo with the camera at 1024 px at most', async () => {
		const { renderer } = await renderSheet(null)
		await tap(renderer, 'Prendre une photo')
		expect(mockTakePhoto).toHaveBeenCalledWith(1024)
		expect(allText(renderer)).toContain('Enregistrer')
	})

	it('says there is no network, keeps the chosen photo and stays open', async () => {
		mockDeps.isOnline = async () => false
		const { renderer, onClose } = await renderSheet(CURRENT)
		await tap(renderer, 'Choisir une photo')
		await tap(renderer, 'Enregistrer')
		expect(allText(renderer)).toContain('Pas de réseau. Réessayez plus tard.')
		expect(renderer.root.findAllByType(Image).map((node) => node.props.source)).toContainEqual({
			uri: PICKED.uri,
		})
		expect(calls).toEqual([])
		expect(onClose).not.toHaveBeenCalled()
	})

	it('says the photo was not saved when the server refuses it', async () => {
		const { PhotoRefusedError } = jest.requireActual('../lib/profile-photo')
		mockDeps.upload = async () => {
			throw new PhotoRefusedError(400)
		}
		const { renderer, onClose } = await renderSheet(CURRENT)
		await tap(renderer, 'Choisir une photo')
		await tap(renderer, 'Enregistrer')
		expect(allText(renderer)).toContain('La photo n’a pas été enregistrée. Réessayez.')
		expect(onClose).not.toHaveBeenCalled()
	})

	it('explains a refused camera with the same text as the Messages', async () => {
		mockTakePhoto.mockResolvedValue({ kind: 'camera-denied' })
		const { renderer } = await renderSheet(null)
		await tap(renderer, 'Prendre une photo')
		expect(allText(renderer)).toContain(i18n.t('field.messages.files.cameraDenied'))
		expect(allText(renderer)).not.toContain('Enregistrer')
	})

	it('removes the photo when there is one', async () => {
		const { renderer, onClose } = await renderSheet(CURRENT)
		await tap(renderer, 'Retirer la photo')
		expect(calls).toEqual(['setImage:null', 'refresh'])
		expect(onClose).toHaveBeenCalled()
	})

	it('says the photo was not removed when the server refuses it', async () => {
		const { PhotoRefusedError } = jest.requireActual('../lib/profile-photo')
		mockDeps.setImage = async () => {
			throw new PhotoRefusedError(400)
		}
		const { renderer, onClose } = await renderSheet(CURRENT)
		await tap(renderer, 'Retirer la photo')
		expect(allText(renderer)).toContain('La photo n’a pas été retirée. Réessayez.')
		expect(onClose).not.toHaveBeenCalled()
	})

	it('keeps the photo and explains when removing it fails offline', async () => {
		mockDeps.isOnline = async () => false
		const { renderer, onClose } = await renderSheet(CURRENT)
		await tap(renderer, 'Retirer la photo')
		expect(allText(renderer)).toContain('Pas de réseau. Réessayez plus tard.')
		expect(calls).toEqual([])
		expect(onClose).not.toHaveBeenCalled()
	})

	it('paints a dark surface in the dark theme', async () => {
		const { renderer } = await renderSheet(CURRENT, 'dark')
		expect(paintsDarkSurface(renderer.root)).toBe(true)
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
