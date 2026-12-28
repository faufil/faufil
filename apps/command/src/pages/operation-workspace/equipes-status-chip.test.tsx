import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EquipesFilterBar } from './equipes-filter-bar'

const chips = [{ id: 's-dispo', label: 'Disponible', color: '#15803d', count: 2 }]

describe('status chips, compact', () => {
	it('keep the count, the label moves to the tooltip', () => {
		render(
			<EquipesFilterBar
				chips={chips}
				activeStatusIds={new Set()}
				query=""
				onToggleStatus={vi.fn()}
				onQueryChange={vi.fn()}
				compact
			/>,
		)
		const [dispo] = screen.getAllByTestId('status-chip')
		expect(dispo?.textContent).toBe('2')
		expect(dispo?.getAttribute('title')).toBe('Disponible')
		expect(dispo?.getAttribute('aria-label')).toBe('2 Disponible')
	})
})
