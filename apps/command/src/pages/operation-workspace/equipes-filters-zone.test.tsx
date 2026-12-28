import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { EquipesFilterBar, FilterHiddenNotice } from './equipes-filter-bar'
import { EquipesPanelHeader } from './equipes-panel-header'
import { useEquipesFilter } from './use-equipes-filter'
import { useFilterZone } from './use-filter-zone'

// « Filtres » in the Pilotage header, the filter zone it shows or
// hides, and the « ⋯ » display menu.

vi.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, options?: { count?: number }) =>
			options?.count === undefined ? key : `${key}:${options.count}`,
	}),
}))

// The edit-mode header's « Nouvelle équipe » needs tRPC; it plays no part here.
vi.mock('./dialogs', () => ({ CreateTeamDialog: () => null }))

const DISPO = { id: 's-dispo', code: 'available' as const, label: 'Disponible', color: '#15803d' }
const ROUTE = { id: 's-route', code: 'en_route' as const, label: 'En route', color: '#1d4ed8' }
const ASSETS = [
	{ id: 'a1', name: 'Alpha', teamId: null, statusId: DISPO.id },
	{ id: 'a2', name: 'Bravo', teamId: null, statusId: ROUTE.id },
]

type HarnessProps = {
	assets?: typeof ASSETS
	statuses?: (typeof DISPO | typeof ROUTE)[]
	canManage?: boolean
	compact?: boolean
	onToggleCompact?: () => void
}

// Composes the pieces the way `EquipesPanel` does, without its tRPC queries.
function Harness({
	assets = ASSETS,
	statuses = [DISPO, ROUTE],
	canManage = true,
	compact = false,
	onToggleCompact = vi.fn(),
}: HarnessProps) {
	const [editMode, setEditMode] = useState(false)
	const filter = useEquipesFilter({ assets, teams: [], crew: [], statuses, suspended: editMode })
	const zone = useFilterZone()
	return (
		<>
			<EquipesPanelHeader
				editMode={editMode}
				canManage={canManage}
				operationId="op-1"
				organizationId="org-1"
				assetCount={assets.length}
				allExpanded={false}
				onEndEditMode={() => setEditMode(false)}
				onStartEditMode={() => setEditMode(true)}
				onToggleExpandAll={vi.fn()}
				compact={compact}
				onToggleCompact={onToggleCompact}
				filters={{ ...zone, activeCount: filter.activeCount }}
			/>
			{!editMode && zone.open && assets.length > 0 && (
				<EquipesFilterBar
					chips={filter.chips}
					activeStatusIds={filter.filter.statusIds}
					query={filter.filter.query}
					onToggleStatus={filter.toggleStatus}
					onQueryChange={filter.setQuery}
					inputRef={zone.inputRef}
					onEscape={zone.close}
				/>
			)}
			<ul>
				{assets
					.filter((asset) => !filter.filteredOut.has(asset.id))
					.map((asset) => (
						<li key={asset.id}>{asset.name}</li>
					))}
			</ul>
			{filter.filterActive && filter.filteredOut.size > 0 && (
				<FilterHiddenNotice count={filter.filteredOut.size} onShowAll={filter.clear} />
			)}
		</>
	)
}

const filtersButton = () => screen.getByRole('button', { name: /^workspace\.equipes\.filters/ })
const field = () => screen.queryByRole('searchbox')
const chip = (label: string) =>
	screen.getAllByTestId('status-chip').find((el) => el.textContent?.includes(label)) as HTMLElement
const badge = () => screen.queryByTestId('filters-count')?.textContent ?? null

describe('Pilotage « Filtres »', () => {
	it('starts with the zone hidden and the list right under the header', () => {
		render(<Harness />)
		expect(field()).toBeNull()
		expect(filtersButton().getAttribute('aria-expanded')).toBe('false')
		expect(screen.getByText('Alpha')).toBeTruthy()
	})

	it('opens on the field, focused, before the chips', async () => {
		const user = userEvent.setup()
		render(<Harness />)
		await user.click(filtersButton())

		expect(filtersButton().getAttribute('aria-expanded')).toBe('true')
		const input = field() as HTMLElement
		expect(document.activeElement).toBe(input)
		const firstChip = screen.getAllByTestId('status-chip')[0] as HTMLElement
		expect(input.compareDocumentPosition(firstChip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
	})

	it('keeps the filter when hidden, and counts statuses and text', async () => {
		const user = userEvent.setup()
		render(<Harness />)
		await user.click(filtersButton())
		await user.click(chip('Disponible'))
		await user.click(chip('En route'))
		await user.type(field() as HTMLElement, 'alp')
		await user.click(filtersButton())

		expect(field()).toBeNull()
		expect(badge()).toBe('3')
		expect(filtersButton().getAttribute('aria-label')).toBe('workspace.equipes.filtersActive:3')
		expect(screen.queryByText('Bravo')).toBeNull()
		expect(screen.getByText('Alpha')).toBeTruthy()
	})

	it('« Tout afficher » empties everything and drops the count', async () => {
		const user = userEvent.setup()
		render(<Harness />)
		await user.click(filtersButton())
		await user.click(chip('Disponible'))
		await user.click(within(screen.getByTestId('filter-hidden-notice')).getByRole('button'))

		expect(badge()).toBeNull()
		expect(filtersButton().getAttribute('aria-label')).toBe('workspace.equipes.filters')
		expect(screen.getByText('Bravo')).toBeTruthy()
	})

	it('Escape in the empty field hides the zone and gives focus back', async () => {
		const user = userEvent.setup()
		render(<Harness />)
		await user.click(filtersButton())
		await user.type(field() as HTMLElement, 'a')
		await user.keyboard('{Escape}')
		await user.clear(field() as HTMLElement)
		await user.keyboard('{Escape}')

		expect(field()).toBeNull()
		expect(document.activeElement).toBe(filtersButton())
	})

	it('a text made of spaces is not a filter', async () => {
		const user = userEvent.setup()
		render(<Harness />)
		await user.click(filtersButton())
		await user.type(field() as HTMLElement, '   ')

		expect(badge()).toBeNull()
		expect(screen.getByText('Bravo')).toBeTruthy()
	})

	it('a status chosen then deleted no longer filters nor counts', async () => {
		const user = userEvent.setup()
		const { rerender } = render(<Harness />)
		await user.click(filtersButton())
		await user.click(chip('En route'))
		expect(badge()).toBe('1')

		rerender(<Harness statuses={[DISPO]} />)
		expect(badge()).toBeNull()
		expect(screen.getByText('Alpha')).toBeTruthy()
		expect(screen.queryByTestId('filter-hidden-notice')).toBeNull()
	})

	it('has no « Filtres » when the Operation has no Moyen', () => {
		render(<Harness assets={[]} />)
		expect(screen.queryByRole('button', { name: /^workspace\.equipes\.filters/ })).toBeNull()
	})

	it('keeps the filter and the open zone across edit mode', async () => {
		const user = userEvent.setup()
		render(<Harness />)
		await user.click(filtersButton())
		await user.click(chip('Disponible'))
		await user.click(screen.getByRole('button', { name: 'common.edit' }))
		expect(field()).toBeNull()
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.endEditMode' }))

		expect(field()).not.toBeNull()
		expect(badge()).toBe('1')
		expect(screen.queryByText('Bravo')).toBeNull()
	})

	it('gives an Observateur « Filtres » and « ⋯ », without « Modifier »', () => {
		render(<Harness canManage={false} />)
		expect(filtersButton()).toBeTruthy()
		expect(screen.getByRole('button', { name: 'workspace.equipes.displayMenu' })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'common.edit' })).toBeNull()
	})
})

describe('Pilotage « ⋯ » menu', () => {
	it('is used with the keyboard', async () => {
		const user = userEvent.setup()
		const onToggleCompact = vi.fn()
		render(<Harness onToggleCompact={onToggleCompact} />)
		screen.getByRole('button', { name: 'workspace.equipes.displayMenu' }).focus()
		await user.keyboard('{Enter}')

		const items = screen.getAllByRole('menuitem').map((item) => item.textContent)
		expect(items).toEqual([
			'workspace.equipes.expandAll',
			'workspace.compact.showCompact',
			'workspace.equipes.positionsHelp',
		])
		await user.keyboard('{ArrowDown}{Enter}')
		expect(onToggleCompact).toHaveBeenCalledOnce()
	})

	it('has no « Déplier » in compact view, nor without a Moyen', async () => {
		const user = userEvent.setup()
		const { unmount } = render(<Harness compact />)
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.displayMenu' }))
		expect(screen.getAllByRole('menuitem')[0]?.textContent).toBe('workspace.compact.showDetailed')
		unmount()

		render(<Harness assets={[]} />)
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.displayMenu' }))
		expect(screen.queryByText('workspace.equipes.expandAll')).toBeNull()
	})

	it('opens the positions help', async () => {
		const user = userEvent.setup()
		render(<Harness />)
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.displayMenu' }))
		await user.click(screen.getByRole('menuitem', { name: 'workspace.equipes.positionsHelp' }))
		expect(await screen.findByText('glossary.fraicheur.body')).toBeTruthy()
	})
})
