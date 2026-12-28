import type { LayerStyleRules } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { layer } from '@/lib/layer-tree/fixtures'
import { publicLegendRows } from '@/lib/layer-tree/public-legend'
import type { WireLayerTree } from '@/lib/layer-tree/types'

vi.mock('@/pages/operation-workspace/layers-panel/linked/use-layer-links', () => ({
	useLayerLinks: () => new Map(),
}))
vi.mock('@/pages/operation-workspace/layers-panel/use-layer-attributes', () => ({
	useLinkedMetadata: () => undefined,
}))

const { PublicRowLegend } = await import('./public-row-legend')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const rules: LayerStyleRules = {
	color: {
		mode: 'classes',
		attribute: 'type',
		classes: [{ value: 'Citerne', color: '#0f766e' }],
		other: '#555555',
	},
}

// The public link shows, read-only, the legend of a Calque it shows.
describe('PublicRowLegend', () => {
	it('shows the legend of a Calque shown by default, none of one hidden by default', () => {
		const tree: WireLayerTree = {
			layers: [
				{ ...layer('S', null, 'Points'), styleRules: rules },
				{ ...layer('H', null, 'Brouillon'), styleRules: rules, defaultVisible: false },
			],
			features: [],
			sources: [],
		}
		render(
			<I18nextProvider i18n={i18n}>
				{publicLegendRows(tree).map((row) => (
					<PublicRowLegend key={row.id} row={row} tree={tree} />
				))}
			</I18nextProvider>,
		)
		expect(screen.getByRole('region', { name: 'Légende de « Points »' })).toBeTruthy()
		expect(screen.queryByTestId('layer-legend-H')).toBeNull()
		expect(screen.queryByRole('button')).toBeNull()
	})
})
