import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { EquipesFilterBar, FilterHiddenNotice } from './equipes-filter-bar'

const chips = [
	{ id: 's-dispo', label: 'Disponible', color: '#15803d', count: 2 },
	{ id: 's-route', label: 'En route', color: '#1d4ed8', count: 3 },
]

// The panel owns the state; this harness mirrors its toggle so chips can accumulate.
function Harness({ onChange }: { onChange: (ids: string[]) => void }) {
	const [active, setActive] = useState<ReadonlySet<string>>(new Set())
	return (
		<EquipesFilterBar
			chips={chips}
			activeStatusIds={active}
			query=""
			onToggleStatus={(id) => {
				const next = new Set(active)
				if (next.has(id)) next.delete(id)
				else next.add(id)
				setActive(next)
				onChange([...next])
			}}
			onQueryChange={vi.fn()}
		/>
	)
}

describe('EquipesFilterBar', () => {
	it('shows the headcount of each status', () => {
		render(<Harness onChange={vi.fn()} />)
		const [dispo, route] = screen.getAllByTestId('status-chip')
		expect(dispo?.textContent).toBe('2Disponible')
		expect(route?.textContent).toBe('3En route')
	})

	it('toggles a chip and accumulates several', () => {
		const onChange = vi.fn()
		render(<Harness onChange={onChange} />)
		const [dispo, route] = screen.getAllByTestId('status-chip')
		if (!dispo || !route) throw new Error('chips missing')

		fireEvent.click(dispo)
		expect(onChange).toHaveBeenLastCalledWith(['s-dispo'])
		expect(dispo.getAttribute('aria-pressed')).toBe('true')

		fireEvent.click(route)
		expect(onChange).toHaveBeenLastCalledWith(['s-dispo', 's-route'])

		fireEvent.click(dispo)
		expect(onChange).toHaveBeenLastCalledWith(['s-route'])
		expect(dispo.getAttribute('aria-pressed')).toBe('false')
	})

	it('reports what is typed in the text field', () => {
		const onQueryChange = vi.fn()
		render(
			<EquipesFilterBar
				chips={chips}
				activeStatusIds={new Set()}
				query=""
				onToggleStatus={vi.fn()}
				onQueryChange={onQueryChange}
			/>,
		)
		fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'etienne' } })
		expect(onQueryChange).toHaveBeenCalledWith('etienne')
	})
})

describe('FilterHiddenNotice', () => {
	it('says how many are hidden and clears the filter on « Tout afficher »', () => {
		const onShowAll = vi.fn()
		render(<FilterHiddenNotice count={5} onShowAll={onShowAll} />)
		expect(screen.getByTestId('filter-hidden-notice').textContent).toContain(
			'workspace.equipes.hiddenCount',
		)
		fireEvent.click(screen.getByRole('button', { name: 'workspace.equipes.showAll' }))
		expect(onShowAll).toHaveBeenCalledTimes(1)
	})
})
