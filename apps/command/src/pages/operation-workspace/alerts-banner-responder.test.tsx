import { INTERNET_ORIGIN } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AlertRow } from './alert-presentation'

// A Responsable d'alerte who is Membre gets the banner too: take the Alerte in
// charge and lift it, as on the App Terrain, but no « Dépêcher un Moyen ». A Membre who
// is not a Responsable gets nothing, and asks the server for nothing.
let alertRows: AlertRow[] = []
let responderIds: string[] = []
const acknowledgeMutate = vi.fn()
const liftMutate = vi.fn()
const asked: string[] = []

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { __name: string; enabled?: boolean }) => {
		if (options.enabled === false) return { data: undefined }
		asked.push(options.__name)
		if (options.__name === 'responders') {
			return { data: responderIds.map((userId) => ({ userId, name: userId })) }
		}
		return { data: alertRows }
	},
	useMutation: (options: { __name: string }) => ({
		mutate: options.__name === 'acknowledge' ? acknowledgeMutate : liftMutate,
		isPending: false,
	}),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
const useSubscription = vi.fn()
vi.mock('@trpc/tanstack-react-query', () => ({ useSubscription }))

function procedure(name: string) {
	return {
		queryKey: () => [name],
		queryOptions: () => ({ __name: name }),
		mutationOptions: () => ({ __name: name }),
		subscriptionOptions: (_input: unknown, options: { enabled: boolean }) => options,
	}
}
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		alert: {
			listForOperation: procedure('list'),
			acknowledge: procedure('acknowledge'),
			lift: procedure('lift'),
		},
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

const ME = 'user-me'
const ASSET = '33333333-3333-3333-3333-333333333333'

function openSos(): AlertRow {
	return {
		id: crypto.randomUUID(),
		operationId: crypto.randomUUID(),
		assetId: ASSET,
		userId: 'user-crew',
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
	}
}

function renderAsMember() {
	return render(
		<I18nextProvider i18n={i18n}>
			<AlertsBanner
				operationId="op-1"
				access={{ myMembership: { userId: ME, role: 'MEMBER' }, canManageOps: false }}
				assets={[{ id: ASSET, name: 'Alpha 1' }]}
				members={[]}
				onShowOnMap={vi.fn()}
			/>
		</I18nextProvider>,
	)
}

beforeEach(() => {
	alertRows = [openSos()]
	responderIds = []
	asked.length = 0
	vi.clearAllMocks()
})

describe('AlertsBanner for a Membre', () => {
	it('shows a Responsable the SOS, live, without « Dépêcher un Moyen »', () => {
		responderIds = [ME]
		renderAsMember()
		const row = screen.getByTestId('active-alert')
		expect(within(row).getByText(/SOS · Alpha 1/)).toBeTruthy()
		expect(screen.queryByLabelText('Dépêcher un Moyen')).toBeNull()
		expect(useSubscription).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }))
	})

	it('lets a Responsable take the Alerte in charge and lift it', () => {
		responderIds = [ME]
		const [sos] = alertRows
		renderAsMember()
		fireEvent.click(screen.getByRole('button', { name: 'Prendre en charge' }))
		expect(acknowledgeMutate).toHaveBeenCalledWith({ id: sos?.id })
		fireEvent.click(screen.getByRole('button', { name: 'Lever' }))
		fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Lever' }))
		expect(liftMutate).toHaveBeenCalledWith({ id: sos?.id })
	})

	it('shows nothing to a Membre who is not a Responsable, and does not ask for the Alertes', () => {
		responderIds = ['someone-else']
		renderAsMember()
		expect(screen.queryByTestId('alerts-banner')).toBeNull()
		expect(asked).not.toContain('list')
		expect(useSubscription).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }))
	})
})
