import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { MapDisplaySheet, type MapDisplaySheetProps } from './MapDisplaySheet'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const PERIMETER = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }

function props(overrides: Partial<MapDisplaySheetProps> = {}): MapDisplaySheetProps {
	return {
		visible: true,
		onClose: jest.fn(),
		availability: { shownStyleId: 'positron', offlineStyleId: null },
		onSelectStyle: jest.fn(),
		showMoyenLabels: true,
		onToggleMoyenLabels: jest.fn(),
		showPoiLabels: false,
		onTogglePoiLabels: jest.fn(),
		offlineMap: {
			state: { kind: 'ready', styleId: 'streets', sizeBytes: 1, downloadedAt: 0 },
			zone: {
				bounds: PERIMETER,
				missing: [],
				perimeter: PERIMETER,
				tag: { kind: 'downloaded' },
				measured: PERIMETER,
				showDistance: true,
			},
			onShowZone: jest.fn(),
		},
		...overrides,
	}
}

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

// Unmounted after each test: the sheet title's focus timer must not outlive it.
afterEach(() => {
	act(() => activeRenderer?.unmount())
	activeRenderer = null
})

function render(sheetProps: MapDisplaySheetProps) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			createElement(I18nextProvider, { i18n }, createElement(MapDisplaySheet, sheetProps)),
		)
	})
	activeRenderer = renderer
	return renderer
}

const basemap = (renderer: TestRenderer.ReactTestRenderer, id: string) =>
	renderer.root.findByProps({ testID: `map-display-basemap-${id}` })

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
}

describe('MapDisplaySheet', () => {
	it('lists the eight basemaps in order, the shown one announced as selected', () => {
		const renderer = render(props())
		const labels = renderer.root
			.findAll((node) => String(node.props.testID ?? '').startsWith('map-display-basemap-'), {
				deep: false,
			})
			.map((node) => node.props.accessibilityLabel)
		expect(labels).toEqual([
			'Rues',
			'Sobre',
			'Nuit',
			'Satellite',
			'Topo',
			'Plan IGN',
			'Ortho IGN',
			'Humanitaire',
		])
		expect(basemap(renderer, 'positron').props.accessibilityState).toEqual({
			selected: true,
			disabled: false,
		})
		expect(basemap(renderer, 'streets').props.accessibilityState.selected).toBe(false)
	})

	it('applies a basemap on tap', () => {
		const sheetProps = props()
		const renderer = render(sheetProps)
		act(() => basemap(renderer, 'topo').props.onPress())
		expect(sheetProps.onSelectStyle).toHaveBeenCalledWith('topo')
	})

	it('offline, says which basemap is left and disables the others', () => {
		const renderer = render(
			props({ availability: { shownStyleId: 'streets', offlineStyleId: 'streets' } }),
		)
		expect(texts(renderer)).toContain('Hors réseau : seul Rues est disponible.')
		expect(basemap(renderer, 'streets').props.disabled).toBe(false)
		expect(basemap(renderer, 'satellite').props.disabled).toBe(true)
		expect(basemap(renderer, 'satellite').props.accessibilityState.disabled).toBe(true)
	})

	it('opens the zone from the « Carte hors ligne » line', () => {
		const sheetProps = props()
		const renderer = render(sheetProps)
		expect(renderer.root.findAllByProps({ testID: 'offline-map-delete' })).toHaveLength(0)
		act(() => renderer.root.findByProps({ testID: 'offline-map-show-zone' }).props.onPress())
		expect(sheetProps.offlineMap.onShowZone).toHaveBeenCalledTimes(1)
	})
})
