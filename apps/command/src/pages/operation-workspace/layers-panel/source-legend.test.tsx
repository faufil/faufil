import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { sampleTree, source } from '@/lib/layer-tree/fixtures'
import { renderWithRouter } from '@/test-router'

import { MapLayersTreeSectionView } from '../map-layers-tree-section'
import { SourceLegend } from './source-legend'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const LEGEND = 'https://gibs.earthdata.nasa.gov/legends/GPW_Population_Density_2020_V.png'
const NAME = 'NASA SEDAC GPWv4 - Densité de population 2020'

function renderLegend(legendUrl: string | null) {
	render(
		<I18nextProvider i18n={i18n}>
			<SourceLegend name={NAME} legendUrl={legendUrl} indent={0} />
		</I18nextProvider>,
	)
}

// The « Légende » button under a Source raster.
describe('SourceLegend', () => {
	it('shows no button when the source has no legend', () => {
		renderLegend(null)
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('unfolds the legend image, named after the layer', async () => {
		renderLegend(LEGEND)
		const button = screen.getByRole('button', { name: `Légende de « ${NAME} »` })
		expect(screen.queryByRole('img')).toBeNull()

		await userEvent.click(button)
		const image = screen.getByRole('img', { name: NAME }) as HTMLImageElement
		expect(image.src).toBe(LEGEND)
		expect(button.getAttribute('aria-expanded')).toBe('true')
	})

	it('says the legend is unavailable when the image does not load', async () => {
		renderLegend(LEGEND)
		await userEvent.click(screen.getByRole('button', { name: `Légende de « ${NAME} »` }))
		fireEvent.error(screen.getByRole('img', { name: NAME }))
		expect(screen.getByText('Légende indisponible')).toBeTruthy()
		expect(screen.queryByRole('img')).toBeNull()
	})
})

describe('the map floating window', () => {
	it('offers « Légende » only for the source that has one', async () => {
		const tree = sampleTree()
		tree.sources = [source('s1', 'B', 'Photo aérienne'), source('s0', null, NAME, LEGEND)]
		await renderWithRouter(
			<I18nextProvider i18n={i18n}>
				<MapLayersTreeSectionView
					tree={tree}
					overrides={{}}
					onToggle={() => {}}
					operationId="op-1"
				/>
			</I18nextProvider>,
		)
		expect(screen.getByRole('button', { name: `Légende de « ${NAME} »` })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Légende de « Photo aérienne »' })).toBeNull()
	})
})
