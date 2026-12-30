import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MapContextMenu } from './map-context-menu'

// A fixed box at `left: x` shrinks to the room left of x: near the right edge its entries
// would wrap, and the width measured to flip it would be the shrunk one.
describe('MapContextMenu width', () => {
	it('keeps its natural width wherever it opens, one line per entry', () => {
		render(
			<MapContextMenu testId="poi-context-menu" x={1000} y={20}>
				<span>item</span>
			</MapContextMenu>,
		)
		const { className } = screen.getByTestId('poi-context-menu')
		expect(className).toContain('w-max')
		expect(className).toContain('whitespace-nowrap')
	})
})
