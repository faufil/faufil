import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { MapOverlayNotices } from './map-overlay-notices'

function renderBar(overrides: {
	selected?: string[]
	onSendToPoi?: ((ids: string[]) => void) | null
	onClearSelection?: () => void
}) {
	const onClearSelection = overrides.onClearSelection ?? vi.fn()
	render(
		<MapOverlayNotices
			debugPositionsAssetId={null}
			debugPositionsLines={[]}
			routeSuggestionCount={0}
			routeNoticeAcknowledged={false}
			setRouteNoticeAcknowledged={vi.fn()}
			computingAssignments={[]}
			assetById={new Map()}
			selectedAssetIds={new Set(overrides.selected ?? [])}
			onClearSelection={onClearSelection}
			onSendToPoi={overrides.onSendToPoi}
		/>,
	)
	return { onClearSelection }
}

// The floating selection bar.
describe('selection bar', () => {
	it('is absent without a selection', () => {
		renderBar({})
		expect(screen.queryByTestId('selection-bar')).toBeNull()
	})

	it('shows the count and hands the selection to the POI picker', () => {
		const onSendToPoi = vi.fn()
		renderBar({ selected: ['a1', 'a2'], onSendToPoi })
		expect(screen.getByTestId('selection-bar').textContent).toContain(
			'workspace.equipes.selectionBar',
		)
		fireEvent.click(screen.getByTestId('selection-bar-send'))
		expect(onSendToPoi).toHaveBeenCalledWith(['a1', 'a2'])
	})

	it('clears the selection with the cross and with Escape', () => {
		const { onClearSelection } = renderBar({ selected: ['a1'], onSendToPoi: vi.fn() })
		fireEvent.click(screen.getByRole('button', { name: 'workspace.equipes.groupActions.clear' }))
		expect(onClearSelection).toHaveBeenCalledTimes(1)
		fireEvent.keyDown(window, { key: 'Escape' })
		expect(onClearSelection).toHaveBeenCalledTimes(2)
	})

	it('leaves Escape to a field being typed in', () => {
		const { onClearSelection } = renderBar({ selected: ['a1'], onSendToPoi: vi.fn() })
		const field = document.createElement('input')
		document.body.appendChild(field)
		fireEvent.keyDown(field, { key: 'Escape' })
		expect(onClearSelection).not.toHaveBeenCalled()
		field.remove()
	})

	it('empties the selection on Escape from a checked checkbox of the list', () => {
		const { onClearSelection } = renderBar({ selected: ['a1'], onSendToPoi: vi.fn() })
		const box = document.createElement('input')
		box.type = 'checkbox'
		document.body.appendChild(box)
		fireEvent.keyDown(box, { key: 'Escape' })
		expect(onClearSelection).toHaveBeenCalledTimes(1)
		box.remove()
	})

	it('shows no bar to someone who cannot send, yet Escape still empties the selection', () => {
		const { onClearSelection } = renderBar({ selected: ['a1'], onSendToPoi: null })
		expect(screen.queryByTestId('selection-bar')).toBeNull()
		fireEvent.keyDown(window, { key: 'Escape' })
		expect(onClearSelection).toHaveBeenCalledTimes(1)
	})
})
