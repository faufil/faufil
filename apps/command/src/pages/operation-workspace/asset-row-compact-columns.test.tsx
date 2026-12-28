import { DndContext } from '@dnd-kit/core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { AssetRowCompact } from './asset-row-compact'
import {
	type CompactColumns,
	CompactColumnsHeader,
	compactColumnsFor,
	splitNameForMiddleCut,
	unreadCountByAsset,
} from './asset-row-compact-columns'
import type { AssetRowItemProps } from './asset-row-item'
import type { AssetRow } from './dialogs'

const available = { id: 'status-1', code: 'available', label: 'Disponible', color: '#15803d' }

function renderCompact(options: {
	name?: string
	unreadMessages?: number
	columns?: CompactColumns
	withHeader?: boolean
}) {
	const columns = options.columns ?? { messages: true, eta: true }
	const props: AssetRowItemProps = {
		asset: {
			row: {
				id: 'asset-1',
				name: options.name ?? 'Alpha 2',
				temporary: false,
				statusId: available.id,
				assetTypeId: null,
				teamId: null,
			} as unknown as AssetRow,
			statuses: [available] as AssetRowItemProps['asset']['statuses'],
			assetTypes: [],
			crew: [],
			presenceByUser: new Map(),
			position: undefined,
			dispatchProgress: null,
			unreadMessages: options.unreadMessages,
		},
		presentation: {
			selected: false,
			editMode: false,
			canManage: true,
			isReadOnlyViewer: false,
			expanded: false,
			compactColumns: columns,
		},
		handlers: {
			onToggleSelect: vi.fn(),
			onToggleExpand: vi.fn(),
			onRecallDestination: null,
			onEdit: vi.fn(),
			onDelete: vi.fn(),
			onViewOnMap: vi.fn(),
			onPlaceOnMap: vi.fn(),
			onChangeStatus: vi.fn(),
			onRemoveFromTeam: vi.fn(),
			onUnassignUser: vi.fn(),
			onViewDebugPositions: vi.fn(),
			onMessage: null,
		},
	}
	return render(
		<DndContext>
			{options.withHeader && <CompactColumnsHeader columns={columns} />}
			<AssetRowCompact {...props} />
		</DndContext>,
	)
}

// The compact view's unread count, its optional columns and its middle-cut names.
describe('compact columns', () => {
	it('shows « 2 » for a Moyen with 2 unread messages', () => {
		renderCompact({ unreadMessages: 2 })
		const cell = screen.getByTestId('compact-messages')
		expect(cell.textContent).toBe('2')
		expect(cell.querySelector('[title]')?.getAttribute('title')).toBe('workspace.compact.unread')
	})

	it('leaves the messages cell empty without unread messages', () => {
		renderCompact({ unreadMessages: 0 })
		expect(screen.getByTestId('compact-messages').textContent).toBe('')
	})

	it('gives no room to the messages and ETA columns when no row needs them, header included', () => {
		renderCompact({ columns: { messages: false, eta: false }, withHeader: true })
		expect(screen.queryByTestId('compact-messages')).toBeNull()
		expect(screen.queryByTestId('compact-eta')).toBeNull()
		expect(screen.queryByTestId('compact-header-messages')).toBeNull()
		expect(screen.queryByTestId('compact-header-eta')).toBeNull()
		// Header and row keep the same columns after the name: Contact then Statut.
		const header = screen.getByTestId('compact-header')
		expect(header.children).toHaveLength(4)
		expect(screen.getByTestId('compact-contact')).toBeTruthy()
		expect(screen.getByTestId('compact-status')).toBeTruthy()
	})

	it('keeps both columns, in the header too, when a row needs them', () => {
		renderCompact({ withHeader: true })
		expect(screen.getByTestId('compact-header-messages')).toBeTruthy()
		expect(screen.getByTestId('compact-header-eta')).toBeTruthy()
		expect(screen.getByTestId('compact-messages')).toBeTruthy()
		expect(screen.getByTestId('compact-eta')).toBeTruthy()
	})

	it.each([
		['Patrouille Valcroissant', 'Valcroissant'],
		['Patrouille Romeyer', 'Romeyer'],
	])('keeps the end of « %s » out of the cut part', (name, tail) => {
		renderCompact({ name })
		const nameBox = screen.getByTestId('compact-name')
		expect(nameBox.getAttribute('title')).toBe(name)
		expect(screen.getByTestId('compact-name-tail').textContent).toBe(tail)
		expect(screen.getByRole('checkbox').getAttribute('aria-label')).toBe(name)
	})
})

describe('compactColumnsFor', () => {
	const route = {
		poiName: 'PC',
		kind: 'poi' as const,
		distanceMeters: 1200,
		durationSeconds: 480 as number | null,
		approximate: false,
		arrivedAt: null,
	}

	it('needs neither column without ETA nor unread message', () => {
		expect(compactColumnsFor([{ id: 'a', statusCode: 'available' }], new Map(), new Map())).toEqual(
			{ messages: false, eta: false },
		)
	})

	it('needs ETA only for an En route Moyen on a computed route', () => {
		const assets = [{ id: 'a', statusCode: 'en_route' as const }]
		expect(compactColumnsFor(assets, new Map([['a', route]]), new Map()).eta).toBe(true)
		expect(
			compactColumnsFor(assets, new Map([['a', { ...route, approximate: true }]]), new Map()).eta,
		).toBe(false)
	})

	it('needs messages when one visible Moyen has an unread message', () => {
		const assets = [{ id: 'a', statusCode: null }]
		expect(compactColumnsFor(assets, new Map(), new Map([['a', 1]])).messages).toBe(true)
		expect(compactColumnsFor(assets, new Map(), new Map([['b', 1]])).messages).toBe(false)
	})
})

describe('unreadCountByAsset', () => {
	it('keeps the unread count of each Moyen fil only', () => {
		const counts = unreadCountByAsset([
			{ targetType: 'operation', targetAssetId: null, unreadCount: 4 },
			{ targetType: 'asset', targetAssetId: 'a', unreadCount: 2 },
			{ targetType: 'asset', targetAssetId: 'b', unreadCount: 0 },
		])
		expect([...counts]).toEqual([['a', 2]])
	})
})

describe('splitNameForMiddleCut', () => {
	it('keeps the last word as the tail', () => {
		expect(splitNameForMiddleCut('Patrouille Romeyer')).toEqual({
			head: 'Patrouille ',
			tail: 'Romeyer',
		})
	})

	it('keeps the last characters of a single word', () => {
		expect(splitNameForMiddleCut('Ambulance12345')).toEqual({ head: 'Ambulanc', tail: 'e12345' })
	})
})
