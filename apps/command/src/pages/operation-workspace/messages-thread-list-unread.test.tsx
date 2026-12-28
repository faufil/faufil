import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { ThreadRow } from './messages-row-types'
import { MessagesThreadList } from './messages-thread-list'

function thread(overrides: Partial<ThreadRow> & { label: string }): ThreadRow {
	return {
		targetType: 'team',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
		lastMessage: null,
		unreadCount: 0,
		...overrides,
	}
}

const READ_TEAM = thread({ targetTeamId: 'team-1', label: 'Équipe Lyon 3' })
const UNREAD_ASSET = thread({
	targetType: 'asset',
	targetAssetId: 'asset-1',
	label: 'Alpha 2',
	unreadCount: 3,
})

const BASE_PROPS = {
	threads: [READ_TEAM, UNREAD_ASSET],
	selected: null,
	onSelect: vi.fn(),
	query: '',
	onQueryChange: vi.fn(),
	currentUserId: 'me',
	positionByAssetId: new Map(),
}

const toggle = () => screen.getByRole('button', { name: 'workspace.messages.unreadFilter' })

describe('MessagesThreadList, "Non lus"', () => {
	it('keeps only unread fils, and stacks with the search', () => {
		const { rerender } = render(<MessagesThreadList {...BASE_PROPS} />)
		fireEvent.click(toggle())
		expect(toggle().getAttribute('aria-pressed')).toBe('true')
		expect(screen.queryByText('Équipe Lyon 3')).toBeNull()
		expect(screen.getByText('Alpha 2')).not.toBeNull()

		rerender(<MessagesThreadList {...BASE_PROPS} query="lyon" />)
		expect(screen.queryByText('Alpha 2')).toBeNull()
		expect(screen.queryByText('Équipe Lyon 3')).toBeNull()
	})

	it('keeps the open fil listed once it has been read', () => {
		render(<MessagesThreadList {...BASE_PROPS} selected={READ_TEAM} />)
		fireEvent.click(toggle())
		expect(screen.getByText('Équipe Lyon 3')).not.toBeNull()
	})
})
