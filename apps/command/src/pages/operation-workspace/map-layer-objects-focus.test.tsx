import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sampleTree } from '@/lib/layer-tree/fixtures'

// While a Calque is being set, a veil dims everything
// drawn under it, and that Calque's Objets are drawn above it.

const mapTree = vi.hoisted(() => ({
	current: { tree: undefined as unknown, focusIds: null as ReadonlySet<string> | null },
}))

vi.mock('react-map-gl/maplibre', () => ({
	Source: ({
		id,
		data,
		children,
	}: { id: string; data: { features: { properties: { id: string } }[] }; children: ReactNode }) => (
		<div data-testid={id} data-ids={data.features.map((f) => f.properties.id).join(',')}>
			{children}
		</div>
	),
	Layer: ({ id, layout }: { id: string; layout?: { visibility?: string } }) => (
		<div data-testid={id} data-visibility={layout?.visibility ?? 'visible'} />
	),
	useMap: () => ({ current: undefined }),
}))
vi.mock('./use-map-layer-tree', () => ({ useMapLayerTree: () => mapTree.current }))
vi.mock('./map-linked-layers', () => ({ MapLinkedLayers: () => null }))
vi.mock('./workspace-context', () => ({ useOptionalOperationWorkspace: () => undefined }))

const { MapLayerObjects } = await import('./map-layer-objects')

function idsIn(sourceId: string): string[] {
	return (screen.getByTestId(sourceId).dataset.ids ?? '').split(',').filter(Boolean).sort()
}

beforeEach(() => {
	mapTree.current = { tree: sampleTree(), focusIds: null }
})

describe('MapLayerObjects — Calque focus', () => {
	it('draws every Objet under a hidden veil outside a Calque session', () => {
		render(<MapLayerObjects operationId="op" />)
		expect(screen.getByTestId('calque-focus-veil').dataset.visibility).toBe('none')
		expect(idsIn('layer-objects-source')).toEqual(['f1', 'f2', 'f3'])
		expect(idsIn('layer-objects-focus-source')).toEqual([])
	})

	it('shows the veil and lifts the focused Calque and its sub-Calques above it', () => {
		mapTree.current.focusIds = new Set(['A1'])
		render(<MapLayerObjects operationId="op" />)
		expect(screen.getByTestId('calque-focus-veil').dataset.visibility).toBe('visible')
		expect(idsIn('layer-objects-source')).toEqual(['f3'])
		expect(idsIn('layer-objects-focus-source')).toEqual(['f1', 'f2'])
	})

	it('puts the veil back away when the session ends', () => {
		mapTree.current.focusIds = new Set(['A1'])
		const { rerender } = render(<MapLayerObjects operationId="op" />)
		mapTree.current = { tree: sampleTree(), focusIds: null }
		rerender(<MapLayerObjects operationId="op" />)
		expect(screen.getByTestId('calque-focus-veil').dataset.visibility).toBe('none')
		expect(idsIn('layer-objects-source')).toEqual(['f1', 'f2', 'f3'])
	})
})
