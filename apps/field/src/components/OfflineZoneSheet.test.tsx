import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { OfflineMapCardState } from '../lib/offline-map-card'
import { buildOfflinePackMetadata } from '../lib/offline-map-pack'
import { offlineZoneView } from '../lib/offline-map-zone'
import { OfflineZoneSheet, type OfflineZoneSheetProps } from './OfflineZoneSheet'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

// 13 × 12 km around Die; the grown one adds 5 km east (18 × 12 km).
const DIE = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }
const GROWN = { ...DIE, east: 5.523 }
const INSIDE = { lat: 44.75, lon: 5.38 }
const FOUR_KM_EAST = { lat: 44.75, lon: 5.511 }
const PACK = buildOfflinePackMetadata(
	'op-1',
	'Veille',
	DIE,
	new Date(2026, 11, 27, 12).getTime(),
	'ign-plan',
)
const MB = 1024 * 1024

let mounted: TestRenderer.ReactTestRenderer | null = null
afterEach(() => {
	act(() => mounted?.unmount())
	mounted = null
})

function props(
	state: OfflineMapCardState,
	overrides: Partial<OfflineZoneSheetProps> = {},
	perimeter = DIE,
): OfflineZoneSheetProps {
	const withPack = !['to-download', 'too-large'].includes(state.kind)
	const zone = offlineZoneView(state, withPack ? PACK : null, perimeter)
	if (!zone) throw new Error('no zone')
	return {
		visible: true,
		state,
		zone,
		position: INSIDE,
		busy: false,
		onBack: jest.fn(),
		onClose: jest.fn(),
		onHeight: jest.fn(),
		onDownload: jest.fn(),
		onUpdate: jest.fn(),
		onRetry: jest.fn(),
		onDelete: jest.fn(() => Promise.resolve()),
		onChooseBasemap: jest.fn(),
		...overrides,
	}
}

function render(sheetProps: OfflineZoneSheetProps) {
	act(() => {
		mounted = TestRenderer.create(
			createElement(I18nextProvider, { i18n }, createElement(OfflineZoneSheet, sheetProps)),
		)
	})
	return mounted as unknown as TestRenderer.ReactTestRenderer
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
}

function press(renderer: TestRenderer.ReactTestRenderer, testID: string) {
	act(() => renderer.root.findByProps({ testID }).props.onPress())
}

describe('OfflineZoneSheet (maquette 01 to 04 and 09)', () => {
	it('to download: basemap, size, where the person is, Télécharger', () => {
		const sheetProps = props({ kind: 'to-download', styleId: 'ign-plan', large: false })
		const renderer = render(sheetProps)
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'Plan IGN · 13 × 12 km',
			'Vous êtes dans la zone couverte',
			'Télécharger',
		])
		press(renderer, 'offline-map-download')
		expect(sheetProps.onDownload).toHaveBeenCalledTimes(1)
	})

	it('to download, large: warns at once, « Télécharger quand même »', () => {
		const renderer = render(props({ kind: 'to-download', styleId: 'streets', large: true }))
		expect(texts(renderer)).toContain('Téléchargement volumineux')
		expect(texts(renderer)).toContain('Télécharger quand même')
	})

	it('downloading: a progress bar, the percentage and size, no action', () => {
		const state: OfflineMapCardState = {
			kind: 'downloading',
			styleId: 'ign-plan',
			percent: 45,
			sizeBytes: 26 * MB,
		}
		const renderer = render(props(state))
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'Plan IGN · 13 × 12 km',
			'45 % · 26 Mo',
			'Vous êtes dans la zone couverte',
		])
		const bar = renderer.root.findByProps({ accessibilityRole: 'progressbar' })
		expect(bar.props.accessibilityValue.now).toBe(45)
	})

	it('ready: size in Mo, date, Supprimer after a confirmation', async () => {
		const state: OfflineMapCardState = {
			kind: 'ready',
			styleId: 'ign-plan',
			sizeBytes: 58 * MB,
			downloadedAt: PACK.downloadedAt,
		}
		const sheetProps = props(state)
		const renderer = render(sheetProps)
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'Plan IGN · 13 × 12 km · 58 Mo',
			'Téléchargée le 27/12/2026',
			'Vous êtes dans la zone couverte',
			'Supprimer',
		])
		press(renderer, 'offline-map-delete')
		expect(texts(renderer)).toContain('Supprimer la carte hors ligne ?')
		press(renderer, 'map-sheet-cancel')
		expect(texts(renderer)).toContain('Téléchargée le 27/12/2026')
		press(renderer, 'offline-map-delete')
		await act(async () =>
			renderer.root.findByProps({ testID: 'map-sheet-confirm' }).props.onPress(),
		)
		expect(sheetProps.onDelete).toHaveBeenCalledTimes(1)
	})

	it('Périmètre grown: says the PC changed it, the new size, Mettre à jour, no distance', () => {
		const state: OfflineMapCardState = {
			kind: 'perimeter-changed',
			styleId: 'ign-plan',
			change: 'grown',
		}
		const sheetProps = props(state, {}, GROWN)
		const renderer = render(sheetProps)
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'La coordination a modifié la zone',
			'Plan IGN · 18 × 12 km',
			'Mettre à jour',
		])
		press(renderer, 'offline-map-update')
		expect(sheetProps.onUpdate).toHaveBeenCalledTimes(1)
	})

	it('Périmètre removed: the pack zone, « Périmètre modifié », only Supprimer', () => {
		const state: OfflineMapCardState = {
			kind: 'perimeter-changed',
			styleId: 'ign-plan',
			change: 'removed',
		}
		const renderer = render(props(state))
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'Périmètre modifié',
			'Plan IGN · 13 × 12 km',
			'Supprimer',
		])
	})

	it('Périmètre too large for the pack basemap: says so, only Supprimer', () => {
		const state: OfflineMapCardState = {
			kind: 'perimeter-changed',
			styleId: 'ign-plan',
			change: 'too-large',
		}
		const renderer = render(props(state))
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'Périmètre modifié',
			'Plan IGN · 13 × 12 km',
			'Zone trop grande pour Plan IGN',
			'Supprimer',
		])
	})

	it('interrupted: the bar where it stopped, then Réessayer', () => {
		const sheetProps = props({ kind: 'interrupted', styleId: 'ign-plan', percent: 45 })
		const renderer = render(sheetProps)
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'Plan IGN · 13 × 12 km',
			'Téléchargement interrompu',
			'Vous êtes dans la zone couverte',
			'Réessayer',
		])
		expect(
			renderer.root.findByProps({ accessibilityRole: 'progressbar' }).props.accessibilityValue.now,
		).toBe(45)
		press(renderer, 'offline-map-retry')
		expect(sheetProps.onRetry).toHaveBeenCalledTimes(1)
	})

	it('too large for Plan IGN: « Choisir un autre fond » goes back to the basemaps', () => {
		const sheetProps = props({ kind: 'too-large', styleId: 'ign-plan' })
		const renderer = render(sheetProps)
		expect(texts(renderer)).toContain('Zone trop grande pour Plan IGN')
		press(renderer, 'offline-map-choose-basemap')
		expect(sheetProps.onChooseBasemap).toHaveBeenCalledTimes(1)
	})

	it('away from the zone: how far, in km', () => {
		const state: OfflineMapCardState = { kind: 'to-download', styleId: 'ign-plan', large: false }
		const renderer = render(props(state, { position: FOUR_KM_EAST }))
		expect(texts(renderer)).toContain('Vous êtes à 4 km de la zone couverte')
	})

	it('position unknown: no distance line', () => {
		const state: OfflineMapCardState = { kind: 'to-download', styleId: 'ign-plan', large: false }
		const renderer = render(props(state, { position: null }))
		expect(renderer.root.findAllByProps({ testID: 'offline-zone-distance' })).toHaveLength(0)
	})

	it('back returns to « Affichage de la carte », close closes', () => {
		const sheetProps = props({ kind: 'to-download', styleId: 'ign-plan', large: false })
		const renderer = render(sheetProps)
		press(renderer, 'offline-zone-back')
		expect(sheetProps.onBack).toHaveBeenCalledTimes(1)
		press(renderer, 'offline-zone-close')
		expect(sheetProps.onClose).toHaveBeenCalledTimes(1)
	})
})
