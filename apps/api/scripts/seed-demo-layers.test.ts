import { describe, expect, it } from 'vitest'
import { layersPendingCreation } from './seed-demo-layers'

const layer = (name: string) => ({
	name,
	sourceLabel: 'IGN',
	urlTemplate: 'https://x/{z}/{x}/{y}',
	attribution: 'IGN',
	defaultOpacity: 70,
})
const LAYERS = [layer('Hydrographie'), layer('Parcellaire cadastral')]

describe('layersPendingCreation', () => {
	it('returns every layer when the Organization has none yet', () => {
		expect(layersPendingCreation([], LAYERS)).toEqual(LAYERS)
	})

	it('excludes layers already present by name, independently of order', () => {
		const existing = [{ name: 'Parcellaire cadastral' }, { name: 'some other layer' }]
		const pending = layersPendingCreation(existing, LAYERS)
		expect(pending.map((layer) => layer.name)).not.toContain('Parcellaire cadastral')
		expect(pending).toHaveLength(LAYERS.length - 1)
	})

	it('returns nothing when the catalog is already complete', () => {
		const existing = LAYERS.map((layer) => ({ name: layer.name }))
		expect(layersPendingCreation(existing, LAYERS)).toEqual([])
	})
})
