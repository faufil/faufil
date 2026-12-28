import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { RouterOutputs } from '@/lib/trpc'

import type { AssetPositionRow } from './messages-row-types'
import { MessagesThreadList } from './messages-thread-list'

type ThreadRow = RouterOutputs['message']['threads'][number]

// Only the fields this component actually reads are worth spelling out — the
// rest of the row shape (operationId, urgent, lat/lon…) is cast away.
function lastMessage(overrides: { authorId: string; authorName: string; text: string }) {
	return { ...overrides, createdAt: new Date() } as unknown as ThreadRow['lastMessage']
}

const ALL_THREAD: ThreadRow = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
	label: 'Tous',
	lastMessage: null,
	unreadCount: 0,
}
const TEAM_THREAD: ThreadRow = {
	targetType: 'team',
	targetOrganizationId: null,
	targetTeamId: 'team-1',
	targetAssetId: null,
	label: 'Équipe Lyon 3',
	lastMessage: lastMessage({ authorId: 'me', authorName: 'Claire Roux', text: 'RAS' }),
	unreadCount: 0,
}
const ASSET_THREAD: ThreadRow = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
	label: 'Alpha 2',
	lastMessage: lastMessage({ authorId: 'u2', authorName: 'Mike', text: 'Sur zone' }),
	unreadCount: 3,
}

const BASE_PROPS = {
	threads: [ALL_THREAD, TEAM_THREAD, ASSET_THREAD],
	selected: null,
	onSelect: vi.fn(),
	query: '',
	onQueryChange: vi.fn(),
	currentUserId: 'me',
	positionByAssetId: new Map(),
}

describe('MessagesThreadList', () => {
	it('groups threads under their nature heading', () => {
		render(<MessagesThreadList {...BASE_PROPS} />)
		expect(screen.getByText('workspace.messages.groups.broadcast')).not.toBeNull()
		expect(screen.getByText('workspace.messages.groups.team')).not.toBeNull()
		expect(screen.getByText('workspace.messages.groups.asset')).not.toBeNull()
	})

	it('shows an unread badge with the count on an unread thread', () => {
		render(<MessagesThreadList {...BASE_PROPS} />)
		expect(screen.getByText('3')).not.toBeNull()
	})

	it("prefixes the preview line with 'Vous' when the caller wrote the last message", () => {
		render(<MessagesThreadList {...BASE_PROPS} />)
		expect(screen.getByText('workspace.messages.you : RAS')).not.toBeNull()
	})

	it('calls onSelect with the thread target when a row is clicked', () => {
		const onSelect = vi.fn()
		render(<MessagesThreadList {...BASE_PROPS} onSelect={onSelect} />)
		fireEvent.click(screen.getByText('Alpha 2'))
		expect(onSelect).toHaveBeenCalledWith(
			expect.objectContaining({ targetType: 'asset', targetAssetId: 'asset-1' }),
		)
	})

	it('filters the list by the search query', () => {
		render(<MessagesThreadList {...BASE_PROPS} query="alpha" />)
		expect(screen.queryByText('Équipe Lyon 3')).toBeNull()
		expect(screen.getByText('Alpha 2')).not.toBeNull()
	})

	it('shows the empty-threads message when there are no threads at all', () => {
		render(<MessagesThreadList {...BASE_PROPS} threads={[]} />)
		expect(screen.getByText('workspace.messages.emptyThreads')).not.toBeNull()
	})

	// A discreet tinted fill, not the solid green/white aplat that
	// used to overwrite every child's own text/badge colour.
	it('gives the selected fil a discreet tint, not a solid primary fill', () => {
		render(
			<MessagesThreadList
				{...BASE_PROPS}
				selected={{
					targetType: 'asset',
					targetOrganizationId: null,
					targetTeamId: null,
					targetAssetId: 'asset-1',
				}}
			/>,
		)
		const row = screen.getByText('Alpha 2').closest('button')
		expect(row?.className).toContain('bg-accent')
		expect(row?.className).not.toContain('bg-primary')
	})

	// Fraîcheur moves onto the avatar's corner instead of sitting
	// alone in front of the preview line.
	it("poses the Fraîcheur dot on the Moyen's avatar", () => {
		render(
			<MessagesThreadList
				{...BASE_PROPS}
				positionByAssetId={
					new Map([
						[
							'asset-1',
							{ lastCapturedAt: new Date().toISOString() } as unknown as AssetPositionRow,
						],
					])
				}
			/>,
		)
		const row = screen.getByText('Alpha 2').closest('button') as HTMLElement
		const dot = screen.getByLabelText('workspace.presence.online')
		expect(row.contains(dot)).toBe(true)
		expect(dot.className).toContain('absolute')
	})
})
