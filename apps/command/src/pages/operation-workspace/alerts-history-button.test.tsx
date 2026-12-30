import { INTERNET_ORIGIN } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AlertRow } from './alert-presentation'

// The history behind the header button: what it counts and what it lists.
let alertRows: AlertRow[] = []

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: alertRows }) }))
vi.mock('@tanstack/react-router', () => ({
	Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ alert: { listForOperation: { queryOptions: () => ({}) } } }),
}))

const { I18nextProvider } = await import('react-i18next')
const { AlertsHistoryButton } = await import('./alerts-history-button')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const ASSET = '33333333-3333-3333-3333-333333333333'

function alert(overrides: Partial<AlertRow>): AlertRow {
	return {
		id: crypto.randomUUID(),
		operationId: crypto.randomUUID(),
		assetId: ASSET,
		userId: 'user-1',
		cause: 'check_in_missed',
		state: 'open',
		openedAt: new Date(Date.now() - 16 * 60_000).toISOString(),
		acknowledgedAt: null,
		acknowledgedBy: null,
		closedAt: null,
		closedBy: null,
		closeReason: null,
		escalatedAt: null,
		lastLat: 45.1,
		lastLon: 5.7,
		lastCapturedAt: null,
		lastBatteryLevel: null,
		soloOutingId: null,
		origin: INTERNET_ORIGIN,
		...overrides,
	}
}

const closed = (overrides: Partial<AlertRow>) =>
	alert({ state: 'closed', closedAt: new Date().toISOString(), ...overrides })

const onShowOnMap = vi.fn()

function renderButton(enabled = true) {
	return render(
		<I18nextProvider i18n={i18n}>
			<AlertsHistoryButton
				operationId="op-1"
				enabled={enabled}
				assets={[{ id: ASSET, name: 'Log' }]}
				members={[{ userId: 'user-2', userName: 'André' }]}
				onShowOnMap={onShowOnMap}
			/>
		</I18nextProvider>,
	)
}

const openList = () => fireEvent.click(screen.getByRole('button', { name: /Alertes/ }))

beforeEach(() => {
	alertRows = []
	vi.clearAllMocks()
})

describe('AlertsHistoryButton', () => {
	it('stays away until the Operation has had an Alerte', () => {
		renderButton()
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('stays away from someone who cannot read the register', () => {
		alertRows = [alert({})]
		renderButton(false)
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('counts the open Alertes only, and shows no count when none is open', () => {
		alertRows = [alert({}), alert({ state: 'acknowledged' }), closed({})]
		const { unmount } = renderButton()
		expect(screen.getByTestId('alerts-open-count').textContent).toBe('2')
		unmount()

		alertRows = [closed({})]
		renderButton()
		expect(screen.queryByTestId('alerts-open-count')).toBeNull()
	})

	it('lists open then closed Alertes, each closed one with its reason', () => {
		alertRows = [
			alert({}),
			closed({ cause: 'sos', closeReason: 'lifted', closedBy: 'user-2' }),
			closed({ cause: 'signal_lost', closeReason: 'news_received' }),
		]
		renderButton()
		openList()
		expect(screen.getByText('1 ouverte · 2 closes')).toBeTruthy()
		expect(screen.getByTestId('open-alert').textContent).toContain('ouverte depuis 16 min')
		const past = screen.getAllByTestId('past-alert').map((row) => row.textContent)
		expect(past.join(' ')).toMatch(/levée à \d{2}:\d{2} par André/)
		expect(past.join(' ')).toContain('des nouvelles sont arrivées')
		expect(screen.getByRole('link', { name: 'Voir dans le Journal' })).toBeTruthy()
	})

	it('centres the map on the Moyen of an open Alerte', () => {
		alertRows = [alert({})]
		renderButton()
		openList()
		fireEvent.click(screen.getByRole('button', { name: /Check-in manqué/ }))
		expect(onShowOnMap).toHaveBeenCalledWith(ASSET, { lat: 45.1, lon: 5.7 })
	})
})
