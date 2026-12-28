import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'

// The 24 px row of the compact view.
describe('AssetRowCompact', () => {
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
	const unavailable = { code: 'unavailable', label: 'Indisponible', color: '#57534e' }
	const enRoute = { code: 'en_route', label: 'En route', color: '#1d4ed8' }
	const destination = {
		poiName: 'Point d’écoute 1',
		kind: 'poi' as const,
		distanceMeters: 1200,
		durationSeconds: 480 as number | null,
		approximate: false,
		arrivedAt: null,
	}
	const base = { isReadOnlyViewer: false, canManage: true, compact: true }

	it('shows the status band, the name with its full text, the contact and the status', () => {
		renderRow({ ...base, status: available, position: ago(3) })

		expect(screen.getByTestId('asset-row-status-band').style.backgroundColor).toBe(
			'rgb(21, 128, 61)',
		)
		expect(screen.getByTestId('compact-name').getAttribute('title')).toBe('Alpha 2')
		expect(screen.getByTestId('compact-status').textContent).toBe('Disponible')
		expect(screen.getByTestId('compact-status').style.getPropertyValue('--status-fg')).toMatch(/^#/)
		const contact = screen.getByTestId('compact-contact')
		expect(contact.textContent).toBe('workspace.compact.age.minutes')
		expect(contact.getAttribute('title')).toBe('workspace.moyenLine.lastContact')
		expect(screen.getByTestId('compact-eta').textContent).toBe('')
	})

	it.each([
		['muted', available, 9],
		['warning', available, 10],
		['danger', available, 60],
		['muted', unavailable, 90],
	] as const)('colours the contact %s', (tone, status, minutes) => {
		renderRow({ ...base, status, position: ago(minutes) })
		expect(screen.getByTestId('compact-contact').dataset.tone).toBe(tone)
	})

	it('keeps its five columns for a Moyen without a position', () => {
		renderRow({ ...base, status: available })
		expect(screen.getByTestId('compact-contact').textContent).toBe('—')
		expect(screen.getByTestId('compact-contact').getAttribute('title')).toBe(
			'workspace.presence.never',
		)
		expect(screen.getByTestId('compact-messages')).toBeTruthy()
		expect(screen.getByTestId('compact-eta')).toBeTruthy()
		expect(screen.getByTestId('compact-status')).toBeTruthy()
	})

	it('shows the ETA of an En route Moyen with a route, even with an old position', () => {
		renderRow({ ...base, status: enRoute, position: ago(27), dispatchProgress: destination })
		expect(screen.getByTestId('compact-eta').textContent).not.toBe('')
	})

	it('shows no ETA without a route', () => {
		renderRow({
			...base,
			status: enRoute,
			position: ago(0),
			dispatchProgress: { ...destination, durationSeconds: null, approximate: true },
		})
		expect(screen.getByTestId('compact-eta').textContent).toBe('')
	})

	it.each([
		['ok', soloOuting(), 'muted'],
		[
			'grace',
			soloOuting({ nextCheckInDueAt: new Date(Date.now() - 3 * 60_000).toISOString() }),
			'warning',
		],
		[
			'noNetwork',
			soloOuting({ noNetworkUntil: new Date(Date.now() + 3_600_000).toISOString() }),
			'muted',
		],
	] as const)('replaces the contact with the Check-in delay (%s)', (state, outing, tone) => {
		renderRow({
			...base,
			status: available,
			position: ago(0),
			soloOuting: outing,
		})
		const contact = screen.getByTestId('compact-contact')
		expect(contact.dataset.state).toBe(state)
		expect(contact.dataset.tone).toBe(tone)
		expect(contact.textContent?.startsWith('+')).toBe(state === 'grace')
		expect(screen.getByTestId('compact-solo-icon')).toBeTruthy()
	})

	it('selects on a click on the row, and not through its actions', () => {
		const onToggleSelect = vi.fn()
		renderRow({ ...base, status: available, position: ago(0), onToggleSelect })

		fireEvent.click(screen.getByTestId('compact-status'))
		expect(onToggleSelect).toHaveBeenCalledTimes(1)
		fireEvent.click(screen.getByRole('button', { name: 'workspace.equipes.locate' }))
		expect(onToggleSelect).toHaveBeenCalledTimes(1)
		expect(screen.getByRole('button', { name: 'workspace.equipes.assetRowMenu' })).toBeTruthy()
	})

	it.each([true, false])(
		'does not select when a menu entry is chosen (compact: %s)',
		async (compact) => {
			const onToggleSelect = vi.fn()
			renderRow({ ...base, compact, status: available, position: ago(0), onToggleSelect })

			fireEvent.keyDown(screen.getByRole('button', { name: 'workspace.equipes.assetRowMenu' }), {
				key: 'Enter',
			})
			fireEvent.click(await screen.findByRole('menuitem', { name: 'common.edit' }))
			expect(onToggleSelect).not.toHaveBeenCalled()
		},
	)

	it.each([
		['workspace.compact.age.underOneMinute', 0],
		['workspace.compact.age.minutes', 14],
		['workspace.compact.age.hours', 120],
		['workspace.compact.age.days', 3 * 24 * 60],
	] as const)('writes the contact as %s', (text, minutes) => {
		renderRow({ ...base, status: available, position: ago(minutes) })
		expect(screen.getByTestId('compact-contact').textContent).toBe(text)
	})

	it('writes the end of an announced gap as a clock time', () => {
		const until = new Date(Date.now() + 3_600_000)
		renderRow({
			...base,
			status: available,
			soloOuting: soloOuting({ noNetworkUntil: until.toISOString() }),
		})
		expect(screen.getByTestId('compact-contact').textContent).toBe(
			until.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
		)
	})

	it('shows no crew and no chevron', () => {
		renderRow({
			...base,
			expanded: true,
			crew: [{ id: 'a', userId: 'u', userName: 'Claire', assetId: 'asset-1' }] as never,
		})
		expect(screen.queryByTestId('asset-crew')).toBeNull()
		expect(screen.queryByRole('button', { name: 'workspace.equipes.expandCrew' })).toBeNull()
	})
})
