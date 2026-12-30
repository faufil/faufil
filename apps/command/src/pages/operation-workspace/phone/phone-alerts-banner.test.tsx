import { INTERNET_ORIGIN } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AlertRow } from '../alert-presentation'

// The Alerte under the phone's header, on every tab, and the list it opens.
let alertRows: AlertRow[] = []
let pathname = '/operations/op-1/equipes'
const acknowledgeMutate = vi.fn()
const liftMutate = vi.fn()
const assignMutate = vi.fn()
const navigate = vi.fn()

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
vi.mock('@tanstack/react-router', async (importOriginal) => ({
	...(await importOriginal<typeof import('@tanstack/react-router')>()),
	useNavigate: () => navigate,
	useLocation: ({ select }: { select: (location: { pathname: string }) => string }) =>
		select({ pathname }),
	Link: ({ children }: { children: ReactNode }) => <a href="/journal">{children}</a>,
}))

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
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { PhoneAlertsBanner } = await import('./phone-alerts-banner')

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
			<PhoneAlertsBanner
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
	pathname = '/operations/op-1/equipes'
	vi.clearAllMocks()
})

describe('PhoneAlertsBanner', () => {
	it('renders nothing for someone who cannot read the register', () => {
		alertRows = [alert({})]
		renderBanner('OBSERVER')
		expect(screen.queryByTestId('alerts-banner')).toBeNull()
	})

	it('shows the gravest Alerte alone, solid for a SOS, and counts the others', () => {
		alertRows = [
			alert({ cause: 'battery_low', assetId: ASSET_B }),
			alert({ cause: 'check_in_missed', assetId: ASSET_B }),
			alert({ cause: 'sos' }),
		]
		renderBanner()
		const rows = screen.getAllByTestId('active-alert')
		expect(rows).toHaveLength(1)
		expect(within(rows[0] as HTMLElement).getByText('SOS · Alpha 1')).toBeTruthy()
		expect(rows[0]?.getAttribute('role')).toBe('alert')
		expect(screen.getByTestId('alerts-banner').className).toContain('bg-red-700')
		expect(screen.getByRole('button', { name: '+ 2 autres' })).toBeTruthy()
	})

	it('tints a doubt in amber, with no « autres » when it is alone', () => {
		alertRows = [alert({ cause: 'check_in_missed' })]
		renderBanner()
		expect(screen.getByTestId('alerts-banner').className).toContain('bg-amber-100')
		expect(screen.getByText(/Depuis .* · pas encore prise en charge/)).toBeTruthy()
		expect(screen.queryByRole('button', { name: /autres?$/ })).toBeNull()
	})

	it('takes the Alerte in charge in one touch', () => {
		const open = alert({})
		alertRows = [open]
		renderBanner()
		fireEvent.click(screen.getByRole('button', { name: 'Prendre en charge' }))
		expect(acknowledgeMutate).toHaveBeenCalledWith({ id: open.id })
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

	it('« Voir » frames the Moyen without leaving a map tab', () => {
		alertRows = [alert({})]
		renderBanner()
		fireEvent.click(screen.getByRole('button', { name: 'Voir' }))
		expect(onShowOnMap).toHaveBeenCalledWith(ASSET_A, { lat: 45.1, lon: 5.7 })
		expect(navigate).not.toHaveBeenCalled()
	})

	it('« Voir » from a conversation goes back to Pilotage, where the map shows', () => {
		pathname = '/operations/op-1/messages'
		alertRows = [alert({})]
		renderBanner()
		fireEvent.click(screen.getByRole('button', { name: 'Voir' }))
		expect(onShowOnMap).toHaveBeenCalledWith(ASSET_A, { lat: 45.1, lon: 5.7 })
		expect(navigate).toHaveBeenCalledWith({
			to: '/operations/$operationId/equipes',
			params: { operationId: 'op-1' },
		})
	})

	it('shrinks to one line once taken in charge', () => {
		alertRows = [alert({ state: 'acknowledged', acknowledgedBy: 'me' })]
		const { unmount } = renderBanner()
		expect(screen.queryByRole('button', { name: 'Prendre en charge' })).toBeNull()
		expect(screen.getByText('SOS · vous vous en chargez')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Lever' })).toBeTruthy()
		unmount()

		alertRows = [alert({ state: 'acknowledged', acknowledgedBy: 'user-2' })]
		renderBanner()
		expect(screen.getByText('SOS · prise en charge par Camille')).toBeTruthy()
	})

	it('« + 2 autres » opens the list, open then closed, with « Dépêcher un Moyen »', () => {
		alertRows = [
			alert({ cause: 'sos' }),
			alert({ cause: 'check_in_missed', assetId: ASSET_B }),
			alert({ cause: 'signal_lost', assetId: ASSET_B }),
			alert({ state: 'closed', closedAt: new Date().toISOString(), closeReason: 'lifted' }),
		]
		renderBanner()
		fireEvent.click(screen.getByRole('button', { name: '+ 2 autres' }))
		const list = screen.getByRole('dialog', { name: 'Alertes' })
		expect(within(list).getAllByTestId('open-alert')).toHaveLength(3)
		expect(within(list).getAllByTestId('past-alert')).toHaveLength(1)
		expect(within(list).getAllByLabelText('Dépêcher un Moyen')).toHaveLength(3)

		fireEvent.click(within(list).getByRole('button', { name: /Perte de signal/ }))
		expect(onShowOnMap).toHaveBeenCalledWith(ASSET_B, { lat: 45.1, lon: 5.7 })
		expect(screen.queryByRole('dialog', { name: 'Alertes' })).toBeNull()
	})
})

describe('PhoneAlertsButton', () => {
	async function renderButton(canManageOps: boolean) {
		const { PhoneAlertsButton } = await import('./phone-alerts-button')
		const ws = {
			operationId: 'op-1',
			myMembership: { userId: 'me', role: canManageOps ? 'ADMIN' : 'MEMBER' },
			canManageOps,
			isReadOnlyViewer: false,
			assets: [{ id: ASSET_A, name: 'Alpha 1' }],
			members: [],
			showOnMap: onShowOnMap,
		} as unknown as Parameters<typeof PhoneAlertsButton>[0]['ws']
		return render(
			<I18nextProvider i18n={i18n}>
				<PhoneAlertsButton ws={ws} />
			</I18nextProvider>,
		)
	}

	it('counts the open Alertes and opens the full list, closed ones included', async () => {
		alertRows = [
			alert({}),
			alert({ state: 'closed', closedAt: new Date().toISOString(), closeReason: 'lifted' }),
		]
		await renderButton(true)
		expect(screen.getByTestId('alerts-open-count').textContent).toBe('1')
		fireEvent.click(screen.getByRole('button', { name: 'Alertes, 1 ouverte' }))
		const list = screen.getByRole('dialog', { name: 'Alertes' })
		expect(within(list).getAllByTestId('open-alert')).toHaveLength(1)
		expect(within(list).getAllByTestId('past-alert')).toHaveLength(1)
	})

	it('says when no Alerte is open', async () => {
		await renderButton(true)
		fireEvent.click(screen.getByRole('button', { name: 'Alertes' }))
		expect(screen.getByText('Aucune Alerte ouverte.')).toBeTruthy()
	})

	it('is not shown to those the desktop button is not shown to', async () => {
		await renderButton(false)
		expect(screen.queryByRole('button', { name: /^Alertes/ })).toBeNull()
	})
})
