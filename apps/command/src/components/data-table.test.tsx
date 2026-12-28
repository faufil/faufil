import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DataTable } from './data-table'
import { FilterBar } from './filter-bar'

type Row = { id: string; name: string; members: number }
const rows: Row[] = [
	{ id: 'a', name: 'Secours du Val', members: 12 },
	{ id: 'b', name: 'SDIS 98', members: 1 },
]

describe('DataTable', () => {
	it('shows the empty row across every column when there is nothing to list', () => {
		render(
			<DataTable
				columns={[
					{ key: 'name', header: 'Opération', cell: (row: Row) => row.name },
					{ key: 'members', header: 'Membres', kind: 'number', cell: (row: Row) => row.members },
				]}
				rows={[]}
				rowKey={(row) => row.id}
				empty="Aucune Opération"
			/>,
		)
		const cell = screen.getByRole('cell', { name: 'Aucune Opération' })
		expect(cell.getAttribute('colspan')).toBe('2')
	})

	it('renders a real table whose headers are column headers', () => {
		render(
			<DataTable
				columns={[
					{ key: 'name', header: 'Organisation', cell: (row: Row) => row.name },
					{ key: 'members', header: 'Membres', kind: 'number', cell: (row: Row) => row.members },
				]}
				rows={rows}
				rowKey={(row) => row.id}
				actions={(row) => <button type="button">Actions pour {row.name}</button>}
				actionsLabel="Actions"
			/>,
		)
		const headers = screen.getAllByRole('columnheader')
		expect(headers.map((header) => header.textContent)).toEqual([
			'Organisation',
			'Membres',
			'Actions',
		])
		expect(headers.every((header) => header.getAttribute('scope') === 'col')).toBe(true)
		expect(headers[1]?.className).toContain('text-right')

		const [, firstRow] = screen.getAllByRole('row')
		if (!firstRow) throw new Error('no row')
		const cells = within(firstRow).getAllByRole('cell')
		expect(cells[1]?.textContent).toBe('12')
		expect(cells[1]?.className).toContain('text-right')
		expect(
			within(firstRow).getByRole('button', { name: 'Actions pour Secours du Val' }),
		).toBeTruthy()
	})
})

describe('FilterBar', () => {
	it('shows chips with their count and reports the pressed one', () => {
		const onSelect = vi.fn()
		render(
			<FilterBar
				chipsLabel="Palier"
				chips={[
					{ key: 'all', label: 'Toutes', count: 12, active: true, onSelect: vi.fn() },
					{ key: 'trial', label: 'Essai', count: 2, active: false, onSelect },
				]}
			/>,
		)
		const group = screen.getByRole('group', { name: 'Palier' })
		expect(
			within(group).getByRole('button', { name: 'Toutes 12' }).getAttribute('aria-pressed'),
		).toBe('true')
		fireEvent.click(within(group).getByRole('button', { name: 'Essai 2' }))
		expect(onSelect).toHaveBeenCalledOnce()
	})

	it('labels the search field and the sort select', () => {
		const onSearch = vi.fn()
		const onSort = vi.fn()
		render(
			<FilterBar
				search={{ value: '', onChange: onSearch, placeholder: 'Nom ou tag' }}
				sort={{
					label: 'Trier par',
					value: 'risk',
					options: [
						{ value: 'risk', label: 'Risque' },
						{ value: 'name', label: 'Nom' },
					],
					onChange: onSort,
				}}
			/>,
		)
		fireEvent.change(screen.getByRole('searchbox', { name: 'Nom ou tag' }), {
			target: { value: 'sdis' },
		})
		expect(onSearch).toHaveBeenCalledWith('sdis')
		fireEvent.change(screen.getByRole('combobox', { name: 'Trier par' }), {
			target: { value: 'name' },
		})
		expect(onSort).toHaveBeenCalledWith('name')
	})
})
