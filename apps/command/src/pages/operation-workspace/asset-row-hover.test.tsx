import { DndContext } from '@dnd-kit/core'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MoyenAlarm } from '@/lib/moyen-alarm'

import { AssetRowItem, type AssetRowItemProps } from './asset-row-item'
import { type AssetRowContext, assetRowProps } from './asset-row-props'
import { BASE_ASSET } from './asset-row-test-utils'
import type { AssetRow } from './dialogs'

// Hover, selection and focus of a Moyen card, as drawn on boards 17 and 18, through the props
// Pilotage builds for each card.

const ASSET = { ...BASE_ASSET, statusId: 'status-1' } as AssetRow
type Crew = AssetRowItemProps['asset']['crew']
type Position = NonNullable<AssetRowItemProps['asset']['position']>
const DESTINATION = {
	poiName: 'Point d’écoute 1',
	kind: 'poi' as const,
	distanceMeters: 1200,
	durationSeconds: 480,
	approximate: false,
	arrivedAt: null,
}

const crewOf = (size: number) =>
	Array.from({ length: size }, (_, index) => ({
		id: `assignment-${index}`,
		userId: `user-${index}`,
		userName: `Personne ${index + 1}`,
		userImage: null,
		assetId: ASSET.id,
	})) as unknown as Crew

interface Setup {
	selected?: string[]
	hovered?: string | null
	editMode?: boolean
	crew?: number
	located?: boolean
	unread?: number
	engaged?: boolean
	alarm?: MoyenAlarm
	onViewOnMap?: () => void
	select?: () => void
}

function context(setup: Setup): AssetRowContext {
	const one = <T,>(value: T | undefined) => new Map(value === undefined ? [] : [[ASSET.id, value]])
	return {
		operationId: 'op-1',
		statuses: [{ id: 'status-1', code: 'available', label: 'Disponible', color: '#15803d' }],
		assetTypes: [],
		crewByAsset: one(setup.crew ? crewOf(setup.crew) : undefined),
		presenceByUser: new Map(),
		positionByAsset: one(
			setup.located ? ({ lastCapturedAt: new Date().toISOString() } as Position) : undefined,
		),
		dispatchProgressByAsset: one(setup.engaged ? DESTINATION : undefined),
		hasActiveDestination: () => false,
		soloOutings: { alarmByAsset: one(setup.alarm), outingByAsset: new Map() },
		unreadByAsset: one(setup.unread),
		selectedAssetIds: new Set(setup.selected ?? []),
		hoveredAssetId: setup.hovered ?? null,
		editMode: setup.editMode ?? false,
		canManage: true,
		myMembership: null,
		isReadOnlyViewer: false,
		isExpanded: () => false,
		myMessageIdentity: null,
		select: setup.select ?? vi.fn(),
		toggleExpand: vi.fn(),
		recallDestination: vi.fn(),
		assignPersonFor: () => null,
		onEditAsset: vi.fn(),
		onDeleteAsset: vi.fn(),
		onViewOnMap: setup.onViewOnMap ?? vi.fn(),
		placeOnMapFor: () => null,
		placeByCoordinatesFor: () => null,
		updateAsset: vi.fn(),
		unassignUser: vi.fn(),
		viewDebugPositions: vi.fn(),
		onOpenMessageThread: vi.fn(),
	} as unknown as AssetRowContext
}

function renderCard(setup: Setup = {}) {
	return render(
		<DndContext>
			<AssetRowItem {...assetRowProps(ASSET, context(setup))} />
		</DndContext>,
	)
}

const card = () => screen.getByTestId('asset-row')
const body = () => screen.getByTestId('asset-row-line-2').closest('.group\\/row') as HTMLElement

describe('Moyen card hover', () => {
	it('turns light grey, with no ring, outline or shadow', () => {
		renderCard({ hovered: ASSET.id })
		expect(card().classList).toContain('bg-muted')
		expect(card().className).not.toMatch(/ring-1|ring-primary|shadow|outline/)
	})

	it('has no hover fill in edit mode', () => {
		renderCard({ hovered: ASSET.id, editMode: true })
		expect(card().className).not.toMatch(/hover:bg-|(^| )bg-muted/)
	})

	it('darkens the red of a Moyen in alarm, without a border', () => {
		renderCard({ hovered: ASSET.id, located: true, alarm: { cause: 'sos', openedAt: new Date() } })
		expect(body().className).toContain('bg-[color-mix(in_oklab,var(--red-500)_12%,var(--red-100))]')
		expect(body().className).not.toContain('border')
	})
})

describe('Pilotage list fading', () => {
	it.each([
		['another card is hovered', [], 'asset-2'],
		['another card is selected', ['asset-2'], null],
	])('fades no card while %s', (_case, selected, hovered) => {
		renderCard({ selected, hovered, located: true })
		expect(card().className).not.toMatch(/(^| )opacity-/)
		expect(body().className).not.toMatch(/(^| )opacity-/)
	})
})

describe('Moyen card line 1', () => {
	it('puts Localiser and « … » in the slot of the photos, never on line 2', () => {
		renderCard({ crew: 2, located: true })
		const slot = screen.getByTestId('asset-row-line-slot')
		expect(within(slot).getByTestId('crew-avatars')).toBeTruthy()
		expect(within(slot).getByRole('button', { name: 'workspace.equipes.locate' })).toBeTruthy()
		expect(
			within(slot).getByRole('button', { name: 'workspace.equipes.assetRowMenu' }),
		).toBeTruthy()
		expect(screen.getByTestId('asset-row-line-2').contains(slot)).toBe(false)
	})

	it('keeps the slot as wide at rest as on hover: the actions sit over the photos', () => {
		renderCard({ crew: 1, located: true })
		const slot = screen.getByTestId('asset-row-line-slot')
		const actions = screen.getByTestId('asset-row-hover-actions')
		// Out of the flow, so showing them changes nothing to the slot's width.
		expect(actions.className).toContain('absolute')
		// Never narrower than the two actions, even without crew.
		expect(slot.className).toContain('min-w-[50px]')
		// No fill of their own.
		expect(actions.className).not.toMatch(/(^| )bg-/)
	})

	it('shows the unread messages before the actions, and keeps the chevron', () => {
		renderCard({ crew: 1, unread: 2 })
		const unread = screen.getByTestId('asset-row-unread')
		expect(unread.textContent).toBe('2')
		const slot = screen.getByTestId('asset-row-line-slot')
		expect(unread.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		expect(screen.getByRole('button', { name: 'workspace.equipes.expandCrew' })).toBeTruthy()
	})

	it('keeps the actions shown and « … » pressed while its menu is open', async () => {
		const user = userEvent.setup()
		renderCard({ located: true })
		const menu = screen.getByRole('button', { name: 'workspace.equipes.assetRowMenu' })
		await user.click(menu)
		expect(menu.getAttribute('data-state')).toBe('open')
		expect(menu.className).toContain('data-[state=open]:bg-accent')
		expect(screen.getByTestId('asset-row-hover-actions').className).toContain(
			'group-has-[[data-state=open]]/slot:opacity-100',
		)
	})

	it('says « Sans utilisateur » for a Moyen nobody is assigned to, with no position', () => {
		renderCard()
		expect(screen.getByTestId('asset-row-line-2').textContent).toBe(
			'Disponibleworkspace.moyenLine.noUser',
		)
		expect(screen.queryByTestId('crew-avatars')).toBeNull()
		expect(screen.queryByRole('button', { name: 'workspace.equipes.expandCrew' })).toBeNull()
	})

	it('drops « Sans utilisateur » once someone is assigned, and brings it back', () => {
		const card = (crew: number) => <AssetRowItem {...assetRowProps(ASSET, context({ crew }))} />
		const { rerender } = render(<DndContext>{card(0)}</DndContext>)
		rerender(<DndContext>{card(1)}</DndContext>)
		expect(screen.queryByTestId('moyen-no-user')).toBeNull()
		rerender(<DndContext>{card(0)}</DndContext>)
		expect(screen.getByTestId('moyen-no-user')).toBeTruthy()
	})
})

describe('Moyen card selection', () => {
	it('keeps the Type icon in the pastille, with a green ticked dot once selected', () => {
		renderCard({ selected: [ASSET.id] })
		const dot = screen.getByTestId('asset-row-select-dot')
		const typeIcon = (dot.parentElement as HTMLElement).querySelector(':scope > svg')
		expect(typeIcon?.getAttribute('class')).not.toContain('invisible')
		expect(dot.className).toContain('bg-primary')
		expect(dot.querySelector('svg')).toBeTruthy()
	})

	it('is a checkbox named after the Moyen, reached by Tab and ticked by Space', async () => {
		const user = userEvent.setup()
		const select = vi.fn()
		renderCard({ select })
		await user.tab()
		const checkbox = screen.getByRole('checkbox', { name: ASSET.name })
		expect(document.activeElement).toBe(checkbox)
		await user.keyboard(' ')
		expect(select).toHaveBeenCalledOnce()
	})

	it('draws a blue ring around the card on keyboard focus', () => {
		renderCard()
		expect(card().className).toContain('has-[:focus-visible]:ring-blue-600')
	})

	it('turns a selected card pale green with a primary border', () => {
		renderCard({ selected: [ASSET.id] })
		expect(card().classList).toContain('bg-primary-50')
		expect(card().classList).toContain('border-primary')
	})
})

describe('Moyen card on a screen without hover', () => {
	const matchMedia = window.matchMedia
	afterEach(() => {
		window.matchMedia = matchMedia
	})

	it('always shows « … » next to the photos, and opens its menu on Localiser', async () => {
		window.matchMedia = ((query: string) => ({
			...matchMedia(query),
			matches: query !== '(hover: hover)',
		})) as typeof window.matchMedia
		const user = userEvent.setup()
		const onViewOnMap = vi.fn()
		renderCard({ crew: 1, located: true, onViewOnMap })
		const slot = screen.getByTestId('asset-row-line-slot')
		expect(within(slot).getByTestId('crew-avatars')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'workspace.equipes.locate' })).toBeNull()

		await user.click(within(slot).getByRole('button', { name: 'workspace.equipes.assetRowMenu' }))
		const [first] = screen.getAllByRole('menuitem')
		expect(first?.textContent).toBe('workspace.equipes.locate')
		await user.click(first as HTMLElement)
		expect(onViewOnMap).toHaveBeenCalledOnce()
	})
})
