import type { LayerStyleRules } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { feature, layer } from '@/lib/layer-tree/fixtures'
import { buildLayerRows } from '@/lib/layer-tree/tree'
import type { WireLayerTree } from '@/lib/layer-tree/types'

import type { WireLayerLink } from './linked/use-layer-links'

// The legend under a Calque styled by an attribute.

const links = new Map<string, WireLayerLink>()
let metadata: unknown
vi.mock('./linked/use-layer-links', () => ({ useLayerLinks: () => links }))
vi.mock('./use-layer-attributes', () => ({ useLinkedMetadata: () => metadata }))

const { LayerRowLegend } = await import('./layer-legend')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	links.clear()
	metadata = undefined
})

function typeClasses(citerne: string): LayerStyleRules {
	return {
		color: {
			mode: 'classes',
			attribute: 'type',
			classes: [
				{ value: 'Citerne', color: citerne },
				{ value: 'Poteau', color: '#a16207' },
			],
			other: '#555555',
		},
	}
}

function pointsTree(styleRules: LayerStyleRules): WireLayerTree {
	return {
		layers: [{ ...layer('P', null, "Points d'eau"), styleRules }, layer('C', 'P', 'Citernes')],
		features: [
			{ ...feature('f1', 'C', 'Citerne des Vernes'), properties: { type: 'Citerne' } },
			{ ...feature('f2', 'P', 'Bassin des Marais'), properties: { type: 'Bassin' } },
		],
		sources: [],
	}
}

function TreeLegends({ tree, expanded }: { tree: WireLayerTree; expanded: string[] }) {
	const rows = buildLayerRows(tree, { expandedIds: new Set(expanded) })
	return (
		<I18nextProvider i18n={i18n}>
			{rows.map((row) => (
				<LayerRowLegend key={row.id} row={row} tree={tree} indent={0} />
			))}
		</I18nextProvider>
	)
}

function entries(name: string) {
	const legend = screen.getByRole('region', { name: `Légende de « ${name} »` })
	return within(legend)
		.getAllByRole('listitem')
		.map((item) => item.textContent)
}

describe('LayerRowLegend', () => {
	it('lists the classes under the unfolded Calque, each color with its text', () => {
		render(<TreeLegends tree={pointsTree(typeClasses('#0f766e'))} expanded={['P']} />)
		expect(entries("Points d'eau")).toEqual(['Citerne', 'Poteau', 'Autres'])
		const legend = screen.getByTestId('layer-legend-P')
		expect(within(legend).getByText('type')).toBeTruthy()
		// The swatch is decoration: the text names the class.
		for (const item of within(legend).getAllByRole('listitem')) {
			expect(item.querySelector('[aria-hidden="true"]')).not.toBeNull()
			expect(item.textContent?.trim()).not.toBe('')
		}
	})

	it('shows nothing while the Calque is folded', () => {
		render(<TreeLegends tree={pointsTree(typeClasses('#0f766e'))} expanded={[]} />)
		expect(screen.queryByTestId('layer-legend-P')).toBeNull()
	})

	it('follows a class changed in the style, with no other action', () => {
		const { rerender } = render(
			<TreeLegends tree={pointsTree(typeClasses('#0f766e'))} expanded={['P']} />,
		)
		const swatch = () => screen.getByText('Citerne').previousElementSibling as HTMLElement | null
		expect(swatch()?.style.borderColor).toBe('rgb(15, 118, 110)')
		rerender(<TreeLegends tree={pointsTree(typeClasses('#7c3aed'))} expanded={['P']} />)
		expect(swatch()?.style.borderColor).toBe('rgb(124, 58, 237)')
	})

	it('gives no second legend to a sub-Calque that inherits the style', () => {
		render(<TreeLegends tree={pointsTree(typeClasses('#0f766e'))} expanded={['P', 'C']} />)
		expect(screen.getAllByRole('region')).toHaveLength(1)
		expect(screen.queryByTestId('layer-legend-C')).toBeNull()
	})

	it('shows the legend of a Calque lié at once, « Autres » read from its metadata', () => {
		const tree: WireLayerTree = {
			layers: [{ ...layer('L', null, 'Bornes'), styleRules: typeClasses('#0f766e') }],
			features: [],
			sources: [],
		}
		links.set('L', { layerId: 'L', status: 'ready' } as WireLayerLink)
		metadata = {
			tilestats: {
				layers: [
					{ attributes: [{ attribute: 'type', type: 'string', values: ['Citerne', 'Puits'] }] },
				],
			},
		}
		render(<TreeLegends tree={tree} expanded={[]} />)
		expect(entries('Bornes')).toEqual(['Citerne', 'Poteau', 'Autres'])
	})

	it('draws the steps and the reference discs of number attributes', () => {
		const tree: WireLayerTree = {
			layers: [
				{
					...layer('N', null, 'Nids'),
					styleRules: {
						color: { mode: 'steps', attribute: 'nids', ramp: 'red', breaks: [0, 15, 33], count: 2 },
						size: {
							mode: 'attribute',
							attribute: 'capacite',
							minRadius: 5,
							maxRadius: 22,
							max: 400,
						},
					},
				},
			],
			features: [],
			sources: [],
		}
		render(<TreeLegends tree={tree} expanded={[]} />)
		expect(entries('Nids')).toEqual(['0 à 15', '15 à 33', '25', '100', '400'])
	})
})
