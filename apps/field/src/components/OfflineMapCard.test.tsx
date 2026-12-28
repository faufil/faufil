import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { OfflineMapCardState } from '../lib/offline-map-card'
import type { OfflineZoneView } from '../lib/offline-map-zone'
import { OfflineMapCard } from './OfflineMapCard'
import { ZONE } from './offline-zone.test-fixtures'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const onShowZone = jest.fn()

beforeEach(() => jest.clearAllMocks())

function render(state: OfflineMapCardState, zone: OfflineZoneView | null = ZONE) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(OfflineMapCard, { state, zone, onShowZone }),
			),
		)
	})
	return renderer
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
}

const MB = 1024 * 1024

describe('OfflineMapCard (maquette 08)', () => {
	it.each<[string, OfflineMapCardState, string]>([
		[
			'to download',
			{ kind: 'to-download', styleId: 'ign-plan', large: false },
			'Plan IGN · 13 × 12 km',
		],
		[
			'downloading',
			{ kind: 'downloading', styleId: 'ign-plan', percent: 45, sizeBytes: 26 * MB },
			'45 % · 26 Mo',
		],
		[
			'ready',
			{ kind: 'ready', styleId: 'ign-plan', sizeBytes: 58 * MB, downloadedAt: 0 },
			'Plan IGN · 13 × 12 km · 58 Mo',
		],
		[
			'Périmètre grown',
			{ kind: 'perimeter-changed', styleId: 'ign-plan', change: 'grown' },
			'Il manque une partie',
		],
		[
			'Périmètre shrunk',
			{ kind: 'perimeter-changed', styleId: 'ign-plan', change: 'shrunk' },
			'Périmètre modifié',
		],
		[
			'Périmètre removed',
			{ kind: 'perimeter-changed', styleId: 'ign-plan', change: 'removed' },
			'Périmètre modifié',
		],
		[
			'interrupted',
			{ kind: 'interrupted', styleId: 'ign-plan', percent: 45 },
			'Interrompue à 45 %',
		],
		[
			'createPack failed',
			{ kind: 'interrupted', styleId: 'ign-plan', percent: null },
			'Téléchargement interrompu',
		],
		['too large', { kind: 'too-large', styleId: 'ign-plan' }, 'Trop grande pour Plan IGN'],
	])('%s: one line, and « Voir la zone »', (_, state, subtitle) => {
		const renderer = render(state)
		expect(texts(renderer)).toEqual(['Carte hors ligne', subtitle, 'Voir la zone'])
		act(() => renderer.root.findByProps({ testID: 'offline-map-show-zone' }).props.onPress())
		expect(onShowZone).toHaveBeenCalledTimes(1)
	})

	it('downloading: a progress bar under the line', () => {
		const renderer = render({ kind: 'downloading', styleId: 'streets', percent: 45, sizeBytes: 0 })
		const bar = renderer.root.findByProps({ accessibilityRole: 'progressbar' })
		expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 45 })
	})

	it('raster basemap chosen: says which basemaps can be downloaded, no button', () => {
		const renderer = render({ kind: 'not-packable' }, null)
		expect(texts(renderer)).toEqual([
			'Carte hors ligne',
			'Choisissez Rues, Sobre, Nuit ou Plan IGN.',
		])
	})

	it('no Périmètre: says so, no button', () => {
		const renderer = render({ kind: 'no-perimeter' }, null)
		expect(texts(renderer)).toEqual(['Carte hors ligne', 'Aucun périmètre déclaré'])
	})

	it('the button is a 44 px target', () => {
		const renderer = render({ kind: 'to-download', styleId: 'streets', large: false })
		const button = renderer.root.findByProps({ testID: 'offline-map-show-zone' })
		expect([button.props.style].flat().find((s) => s?.minHeight)?.minHeight).toBe(44)
	})
})
