import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { MessagesConversationHeader } from './messages-conversation-header'

const ALL_TARGET = {
	targetType: 'operation' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const ASSET_TARGET = {
	targetType: 'asset' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}

const BASE_PROPS = {
	label: 'Alpha 2',
	teams: [],
	assets: [],
	positionByAssetId: new Map(),
	searchQuery: '',
	onSearchQueryChange: vi.fn(),
	isSearchCapped: false,
}

describe('MessagesConversationHeader', () => {
	it('renders the fil label', () => {
		render(<MessagesConversationHeader {...BASE_PROPS} target={ALL_TARGET} onCenterOnMap={null} />)
		expect(screen.getByText('Alpha 2')).not.toBeNull()
	})

	it('has no "Centrer sur la carte" action on the Diffusion fil', () => {
		render(<MessagesConversationHeader {...BASE_PROPS} target={ALL_TARGET} onCenterOnMap={null} />)
		expect(screen.queryByLabelText('workspace.messages.actions.centerOnMap')).toBeNull()
	})

	it('shows the "Centrer sur la carte" action when a handler is provided (Moyen/Équipe fils)', () => {
		render(
			<MessagesConversationHeader {...BASE_PROPS} target={ASSET_TARGET} onCenterOnMap={vi.fn()} />,
		)
		expect(screen.getByLabelText('workspace.messages.actions.centerOnMap')).not.toBeNull()
	})

	it('shows the 200-message search cap warning only while actively searching a capped fil', () => {
		const { rerender } = render(
			<MessagesConversationHeader
				{...BASE_PROPS}
				target={ASSET_TARGET}
				onCenterOnMap={null}
				isSearchCapped
				searchQuery=""
			/>,
		)
		expect(screen.queryByText('workspace.messages.searchCapped')).toBeNull()

		rerender(
			<MessagesConversationHeader
				{...BASE_PROPS}
				target={ASSET_TARGET}
				onCenterOnMap={null}
				isSearchCapped
				searchQuery="secteur"
			/>,
		)
		expect(screen.getByText('workspace.messages.searchCapped')).not.toBeNull()
	})

	// The search field folds behind the magnifier by default.
	describe('collapsible search', () => {
		it('hides the search field until the search button is opened', () => {
			render(
				<MessagesConversationHeader {...BASE_PROPS} target={ALL_TARGET} onCenterOnMap={null} />,
			)
			expect(screen.queryByRole('textbox')).toBeNull()
		})

		it('opens the search field, focused, when the search button is clicked', () => {
			render(
				<MessagesConversationHeader {...BASE_PROPS} target={ALL_TARGET} onCenterOnMap={null} />,
			)
			fireEvent.click(
				screen.getByRole('button', { name: 'workspace.messages.actions.searchInThread' }),
			)
			const input = screen.getByRole('textbox')
			expect(input).not.toBeNull()
			expect(document.activeElement).toBe(input)
		})

		it('closes and clears the search on Échap', () => {
			const onSearchQueryChange = vi.fn()
			render(
				<MessagesConversationHeader
					{...BASE_PROPS}
					target={ALL_TARGET}
					onCenterOnMap={null}
					onSearchQueryChange={onSearchQueryChange}
					searchQuery="secteur"
				/>,
			)
			fireEvent.click(
				screen.getByRole('button', { name: 'workspace.messages.actions.searchInThread' }),
			)
			fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
			expect(onSearchQueryChange).toHaveBeenCalledWith('')
			expect(screen.queryByRole('textbox')).toBeNull()
		})

		it('keeps the search button visually active while a query is set, even collapsed', () => {
			render(
				<MessagesConversationHeader
					{...BASE_PROPS}
					target={ALL_TARGET}
					onCenterOnMap={null}
					searchQuery="secteur"
				/>,
			)
			const button = screen.getByRole('button', {
				name: 'workspace.messages.actions.searchInThread',
			})
			expect(button.className).toContain('text-primary')
		})

		// A screen reader must hear the same "there's a filter on" state a
		// sighted operator sees via `text-primary`, as well as whether the
		// panel happens to be expanded.
		it('reflects an active query in aria-pressed too, even collapsed', () => {
			render(
				<MessagesConversationHeader
					{...BASE_PROPS}
					target={ALL_TARGET}
					onCenterOnMap={null}
					searchQuery="secteur"
				/>,
			)
			const button = screen.getByRole('button', {
				name: 'workspace.messages.actions.searchInThread',
			})
			expect(button.getAttribute('aria-pressed')).toBe('true')
		})
	})
})
