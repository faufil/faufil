import { INTERNET_ORIGIN } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AlertRow } from './alert-presentation'

// What the operator sees above the workspace, and which call each gesture makes.
let alertRows: AlertRow[] = []
const acknowledgeMutate = vi.fn()
const liftMutate = vi.fn()
const assignMutate = vi.fn()

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: alertRows }),
	useMutation: (options: { __name: string }) => ({
		mutate:
			options.__name === 'acknowledge'
				? acknowledgeMutate
				: options.__name === 'lift'
					? liftMutate
					: assignMutate,
		isPending: false,
	}),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@trpc/tanstack-react-query', () => ({ useSubscription: vi.fn() }))

function procedure(name: string) {
	return {
		queryKey: () => [name],
		queryOptions: () => ({}),
		mutationOptions: () => ({ __name: name }),
		subscriptionOptions: () => ({}),
	}
}
vi.mock('@/hooks/use-dispatch-choices', () => ({
	useDispatchOptions: (_: string, target: string, assets: { id: string; name: string }[]) =>
		assets.filter((a) => a.id !== target).map((a) => ({ id: a.id, label: a.name })),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		alert: {
			listForOperation: procedure('list'),
			acknowledge: procedure('acknowledge'),
			lift: procedure('lift'),
		},
		poiAssignment: { assign: procedure('assign'), listActive: procedure('listActive') },
		operation: { listAlertResponders: procedure('responders') },
		soloOuting: { listActive: procedure('soloList') },
		realtime: { subscribe: procedure('subscribe') },
		sms: { receipts: procedure('receipts') },
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { AlertsBanner } = await import('./alerts-banner')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const ASSET_A = '33333333-3333-3333-3333-333333333333'
const ASSET_B = '44444444-4444-4444-4444-444444444444'

function alert(overrides: Partial<AlertRow>): AlertRow {
	return {
		id: crypto.randomUUID(),
		operationId: crypto.randomUUID(),
		assetId: ASSET_A,
		userId: 'user-1',
		cause: 'sos',
		state: 'open',
		openedAt: new Date().toISOString(),
		acknowledgedAt: null,
		acknowledgedBy: null,
		closedAt: null,
		closedBy: null,
		closeReason: null,
		escalatedAt: null,
		lastLat: 45.1,
		lastLon: 5.7,
		lastCapturedAt: new Date().toISOString(),
		lastBatteryLevel: null,
		soloOutingId: null,
		origin: INTERNET_ORIGIN,
		...overrides,
	}
}

const onShowOnMap = vi.fn()

function renderBanner(role: 'ADMIN' | 'OBSERVER' = 'ADMIN') {
	return render(
		<I18nextProvider i18n={i18n}>
			<AlertsBanner
				operationId="op-1"
				access={{ myMembership: { userId: 'me', role }, canManageOps: role === 'ADMIN' }}
				assets={[
					{ id: ASSET_A, name: 'Alpha 1' },
					{ id: ASSET_B, name: 'Bravo 2' },
				]}
				members={[{ userId: 'user-2', userName: 'Camille' }]}
				onShowOnMap={onShowOnMap}
			/>
		</I18nextProvider>,
	)
}

beforeEach(() => {
	alertRows = []
	vi.clearAllMocks()
})

describe('AlertsBanner', () => {
	it('renders nothing for someone who cannot read the register', () => {
		alertRows = [alert({})]
		renderBanner('OBSERVER')
		expect(screen.queryByTestId('alerts-banner')).toBeNull()
	})

	it('tells a SOS, a doubt and an information apart by severity and by written cause', () => {
		alertRows = [
			alert({ cause: 'battery_low' }),
			alert({ cause: 'check_in_missed' }),
			alert({ cause: 'sos' }),
		]
		renderBanner()
		const rows = screen.getAllByTestId('active-alert')
		expect(rows.map((row) => row.dataset.severity)).toEqual(['distress', 'doubt', 'info'])
		expect(within(rows[0] as HTMLElement).getByText(/SOS · Alpha 1/)).toBeTruthy()
		expect(within(rows[1] as HTMLElement).getByText(/Check-in manqué/)).toBeTruthy()
		expect(within(rows[2] as HTMLElement).getByText(/Batterie faible/)).toBeTruthy()
	})

	it('acknowledges an open Alerte, and shows who took a taken one in charge', () => {
		const open = alert({})
		alertRows = [open]
		const { unmount } = renderBanner()
		fireEvent.click(screen.getByRole('button', { name: 'Prendre en charge' }))
		expect(acknowledgeMutate).toHaveBeenCalledWith({ id: open.id })
		unmount()

		alertRows = [alert({ state: 'acknowledged', acknowledgedBy: 'user-2' })]
		renderBanner()
		expect(screen.queryByRole('button', { name: 'Prendre en charge' })).toBeNull()
		expect(screen.getByText(/prise en charge par Camille/)).toBeTruthy()
	})

	it('asks for confirmation before lifting', () => {
		const open = alert({})
		alertRows = [open]
		renderBanner()
		fireEvent.click(screen.getByRole('button', { name: 'Lever' }))
		expect(liftMutate).not.toHaveBeenCalled()
		const dialog = screen.getByRole('alertdialog')
		fireEvent.click(within(dialog).getByRole('button', { name: 'Lever' }))
		expect(liftMutate).toHaveBeenCalledWith({ id: open.id })
	})

	it('shows the last known position of the Alerte on the map', () => {
		alertRows = [alert({})]
		renderBanner()
		fireEvent.click(screen.getByRole('button', { name: /Dernière position à/ }))
		expect(onShowOnMap).toHaveBeenCalledWith(ASSET_A, { lat: 45.1, lon: 5.7 })
	})

	it('dispatches another Moyen toward the one in alert', () => {
		alertRows = [alert({})]
		renderBanner()
		fireEvent.change(screen.getByLabelText('Dépêcher un Moyen'), { target: { value: ASSET_B } })
		expect(assignMutate).toHaveBeenCalledWith({ assetId: ASSET_B, targetAssetId: ASSET_A })
	})

	it('leaves closed Alertes to the header button', () => {
		alertRows = [
			alert({ state: 'closed', closedAt: new Date().toISOString(), closeReason: 'lifted' }),
		]
		renderBanner()
		expect(screen.queryByTestId('alerts-banner')).toBeNull()
	})

	it('offers no closed-Alerte line under an open one', () => {
		alertRows = [
			alert({}),
			alert({ state: 'closed', closedAt: new Date().toISOString(), closeReason: 'lifted' }),
		]
		renderBanner()
		expect(screen.getAllByTestId('active-alert')).toHaveLength(1)
		expect(screen.queryByRole('button', { name: /Alertes? closes?/ })).toBeNull()
	})

	it('fills a SOS solid and tints a doubt and an information', () => {
		alertRows = [
			alert({ cause: 'sos' }),
			alert({ cause: 'signal_lost' }),
			alert({ cause: 'battery_low', lastBatteryLevel: 18 }),
		]
		renderBanner()
		const [sos, doubt, info] = screen.getAllByTestId('active-alert')
		expect(sos?.className).toContain('bg-red-700')
		expect(doubt?.className).toContain('bg-amber-100')
		expect(info?.className).toContain('bg-warm-100')
		expect(info?.textContent).toContain('18 %')
	})
})
