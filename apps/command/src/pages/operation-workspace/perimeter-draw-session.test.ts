import type { OperationPerimeter } from '@faufil/domain'
import { describe, expect, it, vi } from 'vitest'

import { startPerimeterDrawSession } from './perimeter-draw-session'
import { RecordingAdapter } from './terra-draw-adapter.test-kit'

const saved: OperationPerimeter = { west: 5.3, south: 44.7, east: 5.5, north: 44.8 }
const suggested: OperationPerimeter = { west: 5.1, south: 44.6, east: 5.6, north: 44.9 }

// The Paramètres map's session: what the fields or « Proposer un cadre » put in
// the draft lands on the map, once.
describe('startPerimeterDrawSession', () => {
	function renderedRings(adapter: RecordingAdapter) {
		return adapter.last.filter((feature) => feature.geometry.type === 'Polygon')
	}

	it('shows the saved frame selected, ready to resize', () => {
		const adapter = new RecordingAdapter()
		const session = startPerimeterDrawSession(adapter, vi.fn())
		session.show(saved)
		expect(renderedRings(adapter)).toHaveLength(1)
		expect(renderedRings(adapter)[0]?.geometry.coordinates[0]).toContainEqual([
			saved.west,
			saved.north,
		])
	})

	it('replaces the frame instead of adding a second one', () => {
		const adapter = new RecordingAdapter()
		const session = startPerimeterDrawSession(adapter, vi.fn())
		session.show(saved)
		session.show(suggested)
		expect(renderedRings(adapter)).toHaveLength(1)
		expect(renderedRings(adapter)[0]?.geometry.coordinates[0]).toContainEqual([
			suggested.west,
			suggested.south,
		])
	})

	it('clears the map for no Périmètre', () => {
		const adapter = new RecordingAdapter()
		const session = startPerimeterDrawSession(adapter, vi.fn())
		session.show(saved)
		session.show(null)
		expect(renderedRings(adapter)).toHaveLength(0)
	})
})
