import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ICON_COMPONENTS } from '@/components/icon-components'

import { type AssetCatalog, AssetLooksValue, buildAssetLooks } from './asset-look'
import { MessagesConversationHeader } from './messages-conversation-header'
import { ThreadAvatar } from './thread-avatar'

const ENGAGED = { id: 'st-engaged', color: '#2563eb' }
const AVAILABLE = { id: 'st-available', color: '#16a34a' }
const CATALOG: AssetCatalog = {
	statuses: [ENGAGED, AVAILABLE],
	assetTypes: [{ id: 'type-foot', icon: 'Footprints' }],
	activeAssignments: [
		{ assetId: 'asset-1', userId: 'u1', userName: 'Marion Peyre', userImage: null },
		{ assetId: 'asset-1', userId: 'u2', userName: 'Joël Grange', userImage: null },
		{ assetId: 'asset-2', userId: 'u3', userName: 'Rose Amblard', userImage: null },
	],
}
const LAVAL = { id: 'asset-1', statusId: ENGAGED.id, assetTypeId: 'type-foot' }

describe('buildAssetLooks', () => {
	it('takes the Type icon, the status colour and the crew of each Moyen', () => {
		const look = buildAssetLooks([LAVAL], CATALOG).get('asset-1')
		expect(look?.Icon).toBe(ICON_COMPONENTS.Footprints)
		expect(look?.color).toBe(ENGAGED.color)
		expect(look?.crew.map((member) => member.name)).toEqual(['Marion Peyre', 'Joël Grange'])
	})

	it('falls back to the truck and no colour for an unknown Type and status', () => {
		const look = buildAssetLooks(
			[{ id: 'asset-9', statusId: 'gone', assetTypeId: 'gone' }],
			CATALOG,
		).get('asset-9')
		expect(look).toEqual({ Icon: ICON_COMPONENTS.Truck, color: null, crew: [] })
	})
})

describe('ThreadAvatar for a Moyen', () => {
	it('draws its icon on its status colour, never initials, and follows a status change', () => {
		const avatar = (asset: typeof LAVAL) => (
			<AssetLooksValue value={buildAssetLooks([asset], CATALOG)}>
				<ThreadAvatar nature="asset" assetId="asset-1" />
			</AssetLooksValue>
		)
		const { rerender } = render(avatar(LAVAL))
		const drawn = screen.getByTestId('asset-avatar')
		expect(drawn.style.color).toBe('rgb(37, 99, 235)')
		expect(drawn.textContent).toBe('')
		expect(drawn.querySelector('svg')).toBeTruthy()

		rerender(avatar({ ...LAVAL, statusId: AVAILABLE.id }))
		expect(screen.getByTestId('asset-avatar').style.color).toBe('rgb(22, 163, 74)')
	})
})

describe('MessagesConversationHeader of a Moyen', () => {
	it('shows its icon and its crew stacked on the right', () => {
		render(
			<AssetLooksValue value={buildAssetLooks([LAVAL], CATALOG)}>
				<MessagesConversationHeader
					target={{
						targetType: 'asset',
						targetOrganizationId: null,
						targetTeamId: null,
						targetAssetId: 'asset-1',
					}}
					label="Binôme Laval"
					teams={[]}
					assets={[]}
					positionByAssetId={new Map()}
					onCenterOnMap={null}
					searchQuery=""
					onSearchQueryChange={vi.fn()}
					isSearchCapped={false}
				/>
			</AssetLooksValue>,
		)
		expect(screen.getByTestId('asset-avatar')).toBeTruthy()
		expect(screen.getAllByTestId('crew-avatar')).toHaveLength(2)
		expect(screen.getByTestId('crew-avatars').getAttribute('title')).toBe(
			'Marion Peyre, Joël Grange',
		)
	})
})
