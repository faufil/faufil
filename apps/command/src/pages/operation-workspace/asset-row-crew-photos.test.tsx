import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'

// The folded card shows its crew as stacked photos on line 1, not as « 2 pers. ».
const crewOf = (size: number) =>
	Array.from({ length: size }, (_, index) => ({
		id: `assignment-${index}`,
		userId: `user-${index}`,
		userName: `Personne ${index + 1}`,
		userImage: null,
		assetId: 'asset-1',
	})) as unknown as AssetRowItemProps['asset']['crew']

const available = { code: 'available', label: 'Disponible', color: '#15803d' }

describe('AssetRowItem crew photos', () => {
	it('shows nothing in place of photos for a Moyen without crew', () => {
		renderRow({ isReadOnlyViewer: false, crew: crewOf(0) })
		expect(screen.queryByTestId('crew-avatars')).toBeNull()
	})

	it.each([
		[1, 1, null],
		[2, 2, null],
		[3, 3, null],
		[5, 3, '+2'],
	])('a crew of %i shows %i photos on line 1, then %s', (size, shown, extra) => {
		renderRow({ isReadOnlyViewer: false, crew: crewOf(size) })
		const stack = screen.getByTestId('crew-avatars')
		expect(within(stack).getAllByTestId('crew-avatar')).toHaveLength(shown)
		expect(within(stack).queryByTestId('crew-avatars-more')?.textContent ?? null).toBe(extra)
		expect(screen.getByTestId('asset-row-line-2').contains(stack)).toBe(false)
	})

	it('no longer counts the crew on line 2, the lowest battery stays', () => {
		renderRow({
			isReadOnlyViewer: false,
			status: available,
			crew: crewOf(2),
			presenceByUser: new Map([['user-0', { capturedAt: new Date(), batteryLevel: 81 }]]),
		})
		const line2 = screen.getByTestId('asset-row-line-2')
		expect(within(line2).queryByTestId('moyen-crew-count')).toBeNull()
		expect(within(line2).getByTestId('moyen-battery')).toBeTruthy()
	})

	it('gives each member a photo once unfolded, and drops the stack', () => {
		renderRow({ isReadOnlyViewer: false, crew: crewOf(2), expanded: true })
		expect(screen.queryByTestId('crew-avatars')).toBeNull()
		const panel = screen.getByTestId('asset-crew')
		expect(within(panel).getAllByTestId('person-avatar')).toHaveLength(2)
	})
})
