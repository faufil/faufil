import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { OfflineMapCardState } from '../lib/offline-map-card'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { OfflineZoneSheet } from './OfflineZoneSheet'
import { zoneSheetProps } from './offline-zone.test-fixtures'

// The zone sheet in the dark theme (maquette 2615, 10): no light color left.

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let mounted: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	if (mounted) await act(() => mounted?.unmount())
	mounted = null
})

describe('OfflineZoneSheet, dark theme', () => {
	it.each<OfflineMapCardState>([
		{ kind: 'to-download', styleId: 'dark', large: true },
		{ kind: 'downloading', styleId: 'dark', percent: 45, sizeBytes: 26_000_000 },
		{ kind: 'ready', styleId: 'dark', sizeBytes: 58_000_000, downloadedAt: 0 },
		{ kind: 'perimeter-changed', styleId: 'dark', change: 'grown' },
		{ kind: 'interrupted', styleId: 'dark', percent: 45 },
		{ kind: 'too-large', styleId: 'ign-plan' },
	])('paints the sheet dark, state %#', async (state) => {
		await act(async () => {
			mounted = TestRenderer.create(
				withScheme(
					'dark',
					<I18nextProvider i18n={i18n}>
						<View>
							<OfflineZoneSheet
								{...zoneSheetProps(state, { position: { lat: 44.75, lon: 5.6 } })}
							/>
						</View>
					</I18nextProvider>,
				),
			)
		})
		const root = (mounted as unknown as TestRenderer.ReactTestRenderer).root
		expect(lightOnlyColors(root)).toEqual([])
		expect(paintsDarkSurface(root)).toBe(true)
	})
})
