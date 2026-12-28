import { act, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'

// One alarm pill, and the Sortie en solo chip's tooltips.
describe('AssetRowItem alarm pill and solo chip', () => {
	const ago = (minutes: number) =>
		({
			lastCapturedAt: new Date(Date.now() - minutes * 60_000).toISOString(),
		}) as AssetRowItemProps['asset']['position']
	const soloOuting = (overrides: Record<string, unknown> = {}) =>
		({
			id: 'outing-1',
			checkInIntervalMinutes: 30,
			graceMinutes: 5,
			plannedEndAt: new Date(Date.now() + 3_600_000).toISOString(),
			nextCheckInDueAt: new Date(Date.now() + 12 * 60_000).toISOString(),
			noNetworkUntil: null,
			...overrides,
		}) as unknown as AssetRowItemProps['asset']['soloOuting']
	const active = { code: 'active', label: 'Actif', color: '#6d28d9' }
	const alarm = (cause: 'sos' | 'check_in_missed' | 'signal_lost', minutes = 18) => ({
		cause,
		openedAt: new Date(Date.now() - minutes * 60_000),
	})
	const card = () => screen.getByTestId('asset-row-line-2').closest('.group\\/row')

	it.each([
		['ok', soloOuting(), 'workspace.soloOuting.tipOk'],
		[
			'grace',
			soloOuting({ nextCheckInDueAt: new Date(Date.now() - 3 * 60_000).toISOString() }),
			'workspace.soloOuting.tipGrace',
		],
		[
			'noNetwork',
			soloOuting({ noNetworkUntil: new Date(Date.now() + 3_600_000).toISOString() }),
			'workspace.soloOuting.tipNoNetwork',
		],
	] as const)('the %s chip uses a keyboard tooltip, not a title', async (_state, outing, key) => {
		renderRow({ isReadOnlyViewer: false, canManage: true, status: active, soloOuting: outing })
		const chip = screen.getByTestId('solo-outing-chip')
		expect(chip.getAttribute('title')).toBeNull()
		expect(chip.tabIndex).toBe(0)
		expect(chip.getAttribute('aria-label')).toBe(key)
		act(() => chip.focus())
		expect((await screen.findAllByText(key)).length).toBeGreaterThan(0)
	})

	it.each(['sos', 'check_in_missed', 'signal_lost'] as const)(
		'shows the red pill for %s, in place of the solo chip',
		(cause) => {
			renderRow({
				isReadOnlyViewer: false,
				canManage: true,
				status: active,
				position: ago(11),
				soloOuting: soloOuting(),
				alarm: alarm(cause),
			})
			const pill = screen.getByTestId('moyen-alarm')
			expect(pill.dataset.cause).toBe(cause)
			expect(pill.textContent).toBe(`workspace.moyenLine.alarm.${cause}`)
			expect(pill.className).toContain('bg-red-700')
			expect(screen.getByTestId('asset-row-line-2').firstElementChild).toBe(pill)
			expect(screen.queryByTestId('solo-outing-chip')).toBeNull()
		},
	)

	it('shows the pill in the compact row, in place of ETA, contact and status', () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			compact: true,
			status: active,
			position: ago(11),
			soloOuting: soloOuting(),
			alarm: alarm('check_in_missed'),
		})
		expect(screen.getByTestId('compact-alarm').contains(screen.getByTestId('moyen-alarm'))).toBe(
			true,
		)
		for (const column of ['compact-eta', 'compact-contact', 'compact-status']) {
			expect(screen.queryByTestId(column)).toBeNull()
		}
		expect(screen.getByTestId('asset-row').className).toContain('bg-red-100')
	})

	it('has no pill without an alarm (a battery_low Alerte never reaches the card)', () => {
		renderRow({ isReadOnlyViewer: false, canManage: true, status: active, position: ago(11) })
		expect(screen.queryByTestId('moyen-alarm')).toBeNull()
		expect(card()?.className).not.toContain('bg-red-100')
	})

	it('drops « Vu il y a » while the alarm is open, keeps the status badge', () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: active,
			position: ago(14),
			alarm: alarm('signal_lost'),
		})
		expect(screen.queryByTestId('moyen-last-seen')).toBeNull()
		expect(screen.getByTestId('asset-row-line-2').textContent).toContain('Actif')
	})

	it('builds the pill tooltip from the expected check-in time and the last position', () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: active,
			position: ago(11),
			soloOuting: soloOuting(),
			alarm: alarm('check_in_missed'),
		})
		const tip = screen.getByTestId('moyen-alarm').getAttribute('aria-label') ?? ''
		expect(tip).toContain('workspace.moyenLine.alarm.check_in_missed_due')
		expect(tip).toContain('workspace.moyenLine.alarm.lastPosition')
	})

	it('opens the pill tooltip on keyboard focus', async () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: active,
			alarm: alarm('sos'),
		})
		const pill = screen.getByTestId('moyen-alarm')
		expect(pill.tabIndex).toBe(0)
		act(() => pill.focus())
		expect(
			(await screen.findAllByText(/workspace\.moyenLine\.alarm\.sos_tip/)).length,
		).toBeGreaterThan(0)
	})

	it('tints the card with a flat: no border, no fade', () => {
		renderRow({ isReadOnlyViewer: false, canManage: true, status: active, alarm: alarm('sos') })
		expect(card()?.className).toContain('bg-red-100')
		expect(card()?.className).not.toContain('opacity-40')
		expect(card()?.className).not.toContain('border')
	})
})
