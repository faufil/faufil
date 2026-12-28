import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createPortal } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'

import { renderRow } from './asset-row-test-utils'
import type { AssetRow, TeamRow } from './dialogs'
import { splitAssetsByTeam } from './equipes-panel-parts'
import { displayedAssetOrder } from './selection-gestures'
import { TeamTitle } from './team-box-parts'
import { useAssetRangeSelection } from './use-asset-range-selection'
import { useAssetSelection } from './use-asset-selection'

// Maj + clic, Ctrl + A and the Équipe checkbox, wired the way
// `EquipesPanel` wires them, without its tRPC queries.

const TEAMS = [
	{ id: 'A', name: 'Secteur A' },
	{ id: 'B', name: 'Secteur B' },
] as TeamRow[]
const ASSETS = [
	{ id: 'a1', teamId: 'A' },
	{ id: 'a2', teamId: 'A' },
	{ id: 'b1', teamId: 'B' },
	{ id: 'b2', teamId: 'B' },
	{ id: 'x1', teamId: null },
] as AssetRow[]

function Panel({ hidden = new Set<string>() }: { hidden?: ReadonlySet<string> }) {
	const selection = useAssetSelection()
	const { assetsByTeam, unassignedAssets } = splitAssetsByTeam(ASSETS, hidden)
	const visibleTeams = TEAMS.filter((team) => assetsByTeam.has(team.id))
	const range = useAssetRangeSelection({
		displayedIds: displayedAssetOrder(visibleTeams, assetsByTeam, unassignedAssets),
		enabled: true,
		onToggleSelect: selection.toggleAssetSelection,
		onAddToSelection: selection.addAssetsToSelection,
	})
	const rows = [...visibleTeams.flatMap((t) => assetsByTeam.get(t.id) ?? []), ...unassignedAssets]
	return (
		<div data-testid="panel" {...range.panelProps}>
			<input aria-label="filter" />
			{createPortal(<button type="button">menu item</button>, document.body)}
			{rows.map((asset) => (
				// biome-ignore lint/a11y/useKeyWithClickEvents: test stand-in for a card
				<div key={asset.id} data-testid={asset.id} onClick={(e) => range.select(asset.id, e)} />
			))}
			<output>{[...selection.selectedAssetIds].sort().join(',')}</output>
		</div>
	)
}

const selected = () => screen.getByRole('status').textContent
const click = (id: string, shiftKey = false) =>
	fireEvent.click(screen.getByTestId(id), { shiftKey })

describe('Maj + clic on the cards', () => {
	it('checks the range from the last clicked Moyen, across two Équipes', () => {
		render(<Panel />)
		click('a2')
		click('b2', true)
		expect(selected()).toBe('a2,b1,b2')
	})

	it('leaves out the Moyens the filter hides', () => {
		render(<Panel hidden={new Set(['a2', 'b1'])} />)
		click('a1')
		click('x1', true)
		expect(selected()).toBe('a1,b2,x1')
	})

	it('acts as a click without an anchor', () => {
		render(<Panel />)
		click('b1', true)
		expect(selected()).toBe('b1')
	})

	it('keeps the anchor on the last plain click, unchecking included', () => {
		render(<Panel />)
		click('a1')
		click('b1')
		click('b1') // unchecked, still the anchor
		click('x1', true)
		expect(selected()).toBe('a1,b1,b2,x1')
	})
})

describe('Ctrl + A in the panel', () => {
	it('adds every Moyen shown, filter included', () => {
		render(<Panel hidden={new Set(['a2'])} />)
		fireEvent.keyDown(screen.getByTestId('panel'), { key: 'a', ctrlKey: true })
		expect(selected()).toBe('a1,b1,b2,x1')
	})

	it('takes Cmd + A too, and leaves a text field alone', () => {
		render(<Panel />)
		fireEvent.keyDown(screen.getByRole('textbox'), { key: 'a', metaKey: true })
		expect(selected()).toBe('')
		fireEvent.keyDown(screen.getByTestId('panel'), { key: 'a', metaKey: true })
		expect(selected()).toBe('a1,a2,b1,b2,x1')
	})
})

describe('a menu portaled out of the panel', () => {
	it('keeps its own Ctrl + A', () => {
		render(<Panel />)
		fireEvent.keyDown(screen.getByRole('button', { name: 'menu item' }), {
			key: 'a',
			ctrlKey: true,
		})
		expect(selected()).toBe('')
	})
})

describe('the cards pass Maj on', () => {
	it.each([false, true])('from a click on the card (compact: %s)', (compact) => {
		const onToggleSelect = vi.fn()
		renderRow({ isReadOnlyViewer: false, compact, onToggleSelect })
		const name = compact ? screen.getByTestId('compact-name') : screen.getByText('Alpha 2')
		fireEvent.click(name, { shiftKey: true })
		expect(onToggleSelect).toHaveBeenCalledWith(expect.objectContaining({ shiftKey: true }))
	})

	it.each([false, true])('from the pastille checkbox (compact: %s)', async (compact) => {
		const user = userEvent.setup()
		const onToggleSelect = vi.fn()
		renderRow({ isReadOnlyViewer: false, compact, onToggleSelect })
		await user.keyboard('{Shift>}')
		await user.click(screen.getByRole('checkbox', { name: 'Alpha 2' }))
		expect(onToggleSelect).toHaveBeenCalledWith({ shiftKey: true })
	})
})

describe('the Équipe checkbox', () => {
	function renderTitle(selectedIds: string[], onToggleSelect = vi.fn()) {
		render(
			<TeamTitle
				team={TEAMS[0] as TeamRow}
				editMode={false}
				assetIds={['a1', 'a2']}
				availability={{ available: 2, total: 2 }}
				selectedAssetIds={new Set(selectedIds)}
				onToggleSelect={onToggleSelect}
			/>,
		)
		return { box: screen.getByRole('checkbox') as HTMLInputElement, onToggleSelect }
	}

	it('shows a dash when only part of the Équipe is checked, and checks it all on click', () => {
		const { box, onToggleSelect } = renderTitle(['a1'])
		expect(box.getAttribute('aria-checked')).toBe('mixed')
		expect(box.indeterminate).toBe(true)
		act(() => box.click())
		expect(onToggleSelect.mock.calls).toEqual([['a2']])
	})

	it('is checked or unchecked otherwise', () => {
		expect(renderTitle(['a1', 'a2']).box.getAttribute('aria-checked')).toBe('true')
	})
})
