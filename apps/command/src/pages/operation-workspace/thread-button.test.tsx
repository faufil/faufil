import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { RouterOutputs } from '@/lib/trpc'

import { EMPTY_DRAFT } from './message-draft-files'
import { threadDraftKey } from './message-drafts'
import { ThreadButton } from './thread-button'

type ThreadRow = RouterOutputs['message']['threads'][number]

const ASSET_THREAD: ThreadRow = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
	label: 'Alpha 2',
	lastMessage: {
		authorId: 'u2',
		authorName: 'Mike',
		text: 'Sur zone',
		createdAt: new Date(),
	} as unknown as ThreadRow['lastMessage'],
	unreadCount: 3,
}

const DRAFTS = { [threadDraftKey(ASSET_THREAD)]: { ...EMPTY_DRAFT, text: 'Repli' } }

function renderRow(selected: ThreadRow | null) {
	render(
		<ThreadButton
			thread={ASSET_THREAD}
			nature="asset"
			selected={selected}
			onSelect={vi.fn()}
			drafts={DRAFTS}
			currentUserId="me"
			position={undefined}
		/>,
	)
}

// A draft replaces the last-message preview, except on the open fil.
describe('ThreadButton draft preview', () => {
	it('shows a draft in place of the preview on a fil that is not open', () => {
		renderRow(null)
		expect(screen.getByText('workspace.messages.draftPreview')).not.toBeNull()
		expect(screen.queryByText(/Sur zone/)).toBeNull()
	})

	it('does not flag the open fil, whose draft is in the composer', () => {
		renderRow(ASSET_THREAD)
		expect(screen.queryByText('workspace.messages.draftPreview')).toBeNull()
		expect(screen.getByText(/Sur zone/)).not.toBeNull()
	})
})
