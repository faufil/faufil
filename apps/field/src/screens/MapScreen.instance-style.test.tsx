import { Text } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import {
	mockProfileStyle,
	mockedStorage,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

// A server profile that serves its own style (« Boîtier local », or
// « Mon serveur » with FAUFIL_MAP_STYLE_URL).
const PUBLIC_STREETS_URL = 'https://tiles.openfreemap.org/styles/liberty'
const BOX_STREETS_URL = 'http://192.168.1.10:8080/styles/streets/style.json'
const SOBRE_URL = 'https://tiles.openfreemap.org/styles/positron'

function map(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByProps({ testID: 'map-libre-map' })
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
}

beforeEach(() => {
	mockProfileStyle.url = BOX_STREETS_URL
})

afterEach(() => {
	mockProfileStyle.url = PUBLIC_STREETS_URL
	__resetLiaisonForTests()
})

describe('MapScreen on a server with its own style', () => {
	it('opens on « Rues » from the server when nothing was chosen', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		expect(map(renderer).props.mapStyle).toBe(BOX_STREETS_URL)
	})

	it('says « En ligne » under every basemap but « Rues » in the display sheet', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await act(() => renderer.root.findByProps({ testID: 'map-settings-trigger' }).props.onPress())
		expect(texts(renderer).filter((text) => text === 'En ligne')).toHaveLength(7)
		const streets = renderer.root.findByProps({ testID: 'map-display-basemap-streets' })
		expect(streets.findAllByType(Text).map((node) => node.props.children)).toEqual(['Rues'])
	})

	it('keeps a basemap chosen by hand', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'positron')
		const { renderer } = await renderMapScreen(readingFixture())
		expect(map(renderer).props.mapStyle).toBe(SOBRE_URL)
	})

	it('shows « Rues » and says so when the chosen basemap fails to load', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'positron')
		const { renderer } = await renderMapScreen(readingFixture())
		await act(() => map(renderer).props.onDidFailLoadingMap())

		expect(map(renderer).props.mapStyle).toBe(BOX_STREETS_URL)
		expect(texts(renderer)).toContain('Fond indisponible, Rues affiché')
		// The choice stays on the device.
		expect(mockedStorage.setItem).not.toHaveBeenCalledWith('faufil-field-map-style', 'streets')
	})

	it('offline, leaves the offline map rule in charge', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'positron')
		recordTransport(false)
		const { renderer } = await renderMapScreen(readingFixture())
		await act(() => map(renderer).props.onDidFailLoadingMap())

		expect(map(renderer).props.mapStyle).toBe(SOBRE_URL)
		expect(texts(renderer)).not.toContain('Fond indisponible, Rues affiché')
	})
})

describe('MapScreen on a server without its own style', () => {
	it('says nothing about « En ligne »', async () => {
		mockProfileStyle.url = PUBLIC_STREETS_URL
		const { renderer } = await renderMapScreen(readingFixture())
		await act(() => renderer.root.findByProps({ testID: 'map-settings-trigger' }).props.onPress())
		expect(texts(renderer)).not.toContain('En ligne')
	})

	it('opens on « Sobre » and keeps a basemap that fails', async () => {
		mockProfileStyle.url = PUBLIC_STREETS_URL
		const { renderer } = await renderMapScreen(readingFixture())
		expect(map(renderer).props.mapStyle).toBe(SOBRE_URL)
		await act(() => map(renderer).props.onDidFailLoadingMap())
		expect(map(renderer).props.mapStyle).toBe(SOBRE_URL)
	})
})
