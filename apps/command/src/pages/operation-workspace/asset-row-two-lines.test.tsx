import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'

// The card on two lines.
describe('AssetRowItem two-line card', () => {
	const ago = (minutes: number) =>
		({
			lastCapturedAt: new Date(Date.now() - minutes * 60_000).toISOString(),
		}) as AssetRowItemProps['asset']['position']
	const soloOuting = (overrides: Record<string, unknown> = {}) =>
		({
			id: 'outing-1',
			checkInIntervalMinutes: 30,
			plannedEndAt: new Date(Date.now() + 3_600_000).toISOString(),
			nextCheckInDueAt: new Date(Date.now() + 12 * 60_000).toISOString(),
			noNetworkUntil: null,
			...overrides,
		}) as unknown as AssetRowItemProps['asset']['soloOuting']
	const available = { code: 'available', label: 'Disponible', color: '#15803d' }
	const enRoute = { code: 'en_route', label: 'En route', color: '#1d4ed8' }
	const active = { code: 'active', label: 'Actif', color: '#6d28d9' }
	const destination = {
		poiName: 'Point d’écoute 1',
		kind: 'poi' as const,
		distanceMeters: 1200,
		durationSeconds: 480 as number | null,
		approximate: false,
		arrivedAt: null,
	}

	it('colours the left band and the badge with the status, and keeps the badge on line 2', () => {
		renderRow({ isReadOnlyViewer: false, canManage: true, status: available })

		expect(screen.getByTestId('asset-row-status-band').style.backgroundColor).toBe(
			'rgb(21, 128, 61)',
		)
		const line2 = screen.getByTestId('asset-row-line-2')
		expect(line2.textContent).toContain('Disponible')
		// The hover actions live on line 1 only, so they can never cover the badge.
		const actions = screen.getByRole('button', {
			name: 'workspace.equipes.placeOnMap',
		}).parentElement
		expect(actions?.contains(line2)).toBe(false)
	})

	it('shows the chevron only for a Moyen with a crew', () => {
		renderRow({ isReadOnlyViewer: false, canManage: true })
		expect(screen.queryByRole('button', { name: 'workspace.equipes.expandCrew' })).toBeNull()
	})

	it('renders no dispatch progress bar, the destination is read on line 2', () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: enRoute,
			position: ago(0),
			dispatchProgress: destination,
		})
		expect(screen.getByTestId('moyen-destination').textContent).toContain('Point d’écoute 1')
		expect(screen.queryByLabelText('workspace.equipes.dispatchProgressLabel')).toBeNull()
	})

	it('shows an approximate distance with « ~ » and no ETA when there is no route', () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: enRoute,
			position: ago(0),
			dispatchProgress: { ...destination, durationSeconds: null, approximate: true },
		})
		const text = screen.getByTestId('moyen-destination').textContent ?? ''
		expect(text).toContain('~')
		expect(text).not.toContain('·')
	})

	it('turns « Vu il y a » amber after 10 minutes and red after an hour on an active Moyen', () => {
		const { unmount } = renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: active,
			position: ago(14),
		})
		expect(screen.getByTestId('moyen-last-seen').dataset.tone).toBe('warning')
		unmount()
		renderRow({ isReadOnlyViewer: false, canManage: true, status: active, position: ago(90) })
		expect(screen.getByTestId('moyen-last-seen').dataset.tone).toBe('danger')
	})

	it.each([
		['ok', soloOuting()],
		['grace', soloOuting({ nextCheckInDueAt: new Date(Date.now() - 3 * 60_000).toISOString() })],
		['noNetwork', soloOuting({ noNetworkUntil: new Date(Date.now() + 3_600_000).toISOString() })],
	] as const)('shows the Sortie en solo chip in its %s state', (state, outing) => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: available,
			position: ago(0),
			soloOuting: outing,
		})
		const chip = screen.getByTestId('solo-outing-chip')
		expect(chip.dataset.state).toBe(state)
		expect(screen.getByTestId('asset-row-line-2').contains(chip)).toBe(true)
	})
})
