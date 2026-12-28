import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { RouterOutputs } from '@/lib/trpc'

import { MessagesThreadList } from './messages-thread-list'

type ThreadRow = RouterOutputs['message']['threads'][number]

const LOCATION = {
	kind: 'poi',
	id: '11111111-1111-4111-8111-111111111111',
	name: 'Citerne de Laval',
	icon: null,
	lat: 44.6824,
	lon: 5.4513,
	positionAt: null,
}

function thread(text: string): ThreadRow {
	return {
		targetType: 'asset',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: 'asset-1',
		label: 'Binôme Laval',
		lastMessage: {
			authorId: 'u2',
			authorName: 'Marion Peyre',
			text,
			location: LOCATION,
			createdAt: new Date(),
		},
		unreadCount: 0,
	} as unknown as ThreadRow
}

function renderList(threads: ThreadRow[]) {
	render(
		<MessagesThreadList
			threads={threads}
			selected={null}
			onSelect={vi.fn()}
			query=""
			onQueryChange={vi.fn()}
			currentUserId="me"
			positionByAssetId={new Map()}
		/>,
	)
}

describe('thread preview of a place', () => {
	it('reads a place sent alone as a pin and its name, without its author', () => {
		renderList([thread('Citerne de Laval (44.68240, 5.45130)')])
		const preview = screen.getByText('Citerne de Laval')
		expect(preview.parentElement?.querySelector('svg')).toBeTruthy()
		expect(screen.queryByText(/Marion Peyre/)).toBeNull()
	})

	it('keeps the author and the text when the message says something of its own', () => {
		renderList([thread('On y va')])
		expect(screen.getByText('Marion Peyre : On y va')).toBeTruthy()
	})
})
