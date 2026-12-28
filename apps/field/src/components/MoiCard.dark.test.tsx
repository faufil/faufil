import { createI18nInstance } from '@faufil/i18n'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { AssetRow } from './AssetRow'
import { StatusHeroCard } from './StatusHeroCard'

// The Moi card's Hors service block and a « Sans position » row, in the dark theme.
const i18n = createI18nInstance('fr')
const noop = () => {}

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function renderDark(element: ReactElement) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme('dark', <I18nextProvider i18n={i18n}>{element}</I18nextProvider>),
		)
	})
	return renderer
}

describe('Moi card pieces in the dark theme', () => {
	it.each<[string, () => ReactElement]>([
		[
			'AssetRow, without a position',
			() => (
				<AssetRow
					name="Alpha 2"
					icon={undefined}
					statusColor="#1e3a8a"
					statusLabel="En route"
					crewLine=""
					noPositionLabel="Sans position"
					showOnMapHint="Voir sur la carte"
					onShowOnMap={null}
				/>
			),
		],
		[
			'StatusHeroCard, out of service',
			() => (
				<StatusHeroCard
					label="Hors service"
					color="#dc2626"
					code="out_of_service"
					description="Votre moyen est signalé inutilisable"
					onOpenDrawer={noop}
					onResume={noop}
					onSetAvailable={noop}
				/>
			),
		],
	])('%s uses no light-only color', async (_name, render) => {
		const renderer = await renderDark(render())
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await act(async () => renderer.unmount())
	})
})
