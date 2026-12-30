import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The banner under the Operation header (design-refs/2924-operation-en-preparation, 05 to 08).
const data: Record<string, unknown> = {}
vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string; enabled?: boolean }) => ({
		data: options.enabled === false ? undefined : data[options.key],
	}),
}))
vi.mock('@/lib/trpc', () => {
	const query = (key: string) => ({
		queryOptions: (_input: unknown, options?: object) => ({ key, ...options }),
	})
	return {
		useTRPC: () => ({ position: { coverage: query('coverage'), listCurrent: query('positions') } }),
	}
})
let tab = 'equipes'
const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
	useLocation: ({ select }: { select: (l: { pathname: string }) => string }) =>
		select({ pathname: `/operations/op-1/${tab}` }),
	useNavigate: () => navigate,
}))
const mutate = vi.fn()
vi.mock('@/components/use-operation-status-update', () => ({
	useOperationStatusUpdate: () => ({ mutate, isPending: false }),
}))
vi.mock('@/components/trial-opening-notice', () => ({ useTrialOpening: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { OperationOpeningBanner } = await import('./operation-opening-banner')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const NOW = new Date('2026-12-29T09:00:00.000Z').getTime()
const OPENED = new Date(NOW - 10 * 60_000).toISOString()
const AFTER = new Date(NOW - 60_000).toISOString()

beforeEach(() => {
	vi.useFakeTimers()
	vi.setSystemTime(NOW)
	tab = 'equipes'
	for (const key of Object.keys(data)) delete data[key]
})
afterEach(() => {
	vi.useRealTimers()
	vi.clearAllMocks()
	window.localStorage.clear()
})

const assets = ['a', 'b', 'c', 'd', 'nobody'].map((id) => ({ id }))
const show = vi.fn()

function workspace(overrides: Record<string, unknown> = {}) {
	return {
		operationId: 'op-1',
		operation: { status: 'ACTIVE', activatedAt: OPENED },
		isOperationAdmin: true,
		readOnly: false,
		assets,
		activeAssignments: [{ assetId: 'a' }, { assetId: 'b' }, { assetId: 'c' }],
		missingPositionFilter: { ids: null, show, clear: vi.fn() },
		...overrides,
	}
}

function renderBanner(ws = workspace(), compact = false) {
	return render(
		<I18nextProvider i18n={i18n}>
			{/* biome-ignore lint/suspicious/noExplicitAny: a partial workspace is enough here */}
			<OperationOpeningBanner ws={ws as any} compact={compact} />
		</I18nextProvider>,
	)
}

const preparing = (isOperationAdmin: boolean) =>
	workspace({ operation: { status: 'PREPARING', activatedAt: null }, isOperationAdmin })

describe('OperationOpeningBanner, in preparation', () => {
	it('offers an Admin to open the Operation, after a confirmation', () => {
		renderBanner(preparing(true))
		const banner = screen.getByTestId('operation-preparing-banner')
		expect(banner.textContent).toBe(
			"Opération en préparation. Les positions du terrain arriveront à l'ouverture.Ouvrir l'Opération",
		)
		fireEvent.click(screen.getByRole('button', { name: "Ouvrir l'Opération" }))
		const dialog = screen.getByRole('alertdialog')
		expect(mutate).not.toHaveBeenCalled()
		const confirm = [...dialog.querySelectorAll('button')].at(-1)
		if (confirm) fireEvent.click(confirm)
		expect(mutate).toHaveBeenCalledWith({ id: 'op-1', status: 'ACTIVE' }, expect.anything())
	})

	it('tells the other roles an Admin will open it, without a button', () => {
		renderBanner(preparing(false))
		const banner = screen.getByTestId('operation-preparing-banner')
		expect(banner.textContent).toBe(
			"Opération en préparation. Les positions du terrain arriveront quand un Admin l'ouvrira.",
		)
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('is not shown in the Remontée dans le temps', () => {
		tab = 'timeTravel'
		renderBanner(preparing(true))
		expect(screen.queryByTestId('operation-preparing-banner')).toBeNull()
	})
})

describe('OperationOpeningBanner, once open', () => {
	it('counts the Moyens that send, live readings included, manual placements not', () => {
		data.coverage = { beaconAssetIds: ['d'], sendingAssetIds: ['a'] }
		data.positions = [
			{ assetId: 'b', accuracy: 12, lastCapturedAt: AFTER },
			{ assetId: 'c', accuracy: null, lastCapturedAt: AFTER },
		]
		renderBanner()
		const banner = screen.getByTestId('operation-opened-banner')
		expect(banner.textContent).toContain(
			'Opération ouverte. 2 Moyens sur 4 envoient leur position.',
		)
		fireEvent.click(screen.getByRole('button', { name: 'Voir les 2 autres' }))
		expect(show).toHaveBeenCalledWith(['c', 'd'])
		expect(navigate).toHaveBeenCalledWith(
			expect.objectContaining({ to: '/operations/$operationId/equipes' }),
		)
	})

	it('speaks in the singular for one Moyen', () => {
		data.coverage = { beaconAssetIds: [], sendingAssetIds: ['a'] }
		renderBanner(workspace({ activeAssignments: [{ assetId: 'a' }, { assetId: 'b' }] }))
		expect(screen.getByTestId('operation-opened-banner').textContent).toContain(
			'1 Moyen sur 2 envoie sa position.',
		)
		expect(screen.getByRole('button', { name: "Voir l'autre" })).toBeTruthy()
	})

	it('says when none sends yet', () => {
		data.coverage = { beaconAssetIds: [], sendingAssetIds: [] }
		renderBanner(workspace({ activeAssignments: [{ assetId: 'a' }] }))
		expect(screen.getByTestId('operation-opened-banner').textContent).toContain(
			"Aucun Moyen sur 1 n'envoie encore sa position.",
		)
	})

	it('goes when every Moyen sends', () => {
		data.coverage = { beaconAssetIds: [], sendingAssetIds: ['a', 'b', 'c'] }
		renderBanner()
		expect(screen.queryByTestId('operation-opened-banner')).toBeNull()
	})

	it('shows nothing without a Moyen that has a person or a beacon', () => {
		data.coverage = { beaconAssetIds: [], sendingAssetIds: [] }
		renderBanner(workspace({ activeAssignments: [] }))
		expect(screen.queryByTestId('operation-opened-banner')).toBeNull()
	})

	it('goes an hour after the opening', () => {
		data.coverage = { beaconAssetIds: [], sendingAssetIds: [] }
		const longAgo = new Date(NOW - 61 * 60_000).toISOString()
		renderBanner(workspace({ operation: { status: 'ACTIVE', activatedAt: longAgo } }))
		expect(screen.queryByTestId('operation-opened-banner')).toBeNull()
	})

	it('stays closed after the cross, for this Operation', () => {
		data.coverage = { beaconAssetIds: [], sendingAssetIds: [] }
		const { unmount } = renderBanner()
		fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
		expect(screen.queryByTestId('operation-opened-banner')).toBeNull()
		unmount()
		renderBanner()
		expect(screen.queryByTestId('operation-opened-banner')).toBeNull()
	})

	it('is not shown on a closed Operation', () => {
		data.coverage = { beaconAssetIds: [], sendingAssetIds: [] }
		renderBanner(workspace({ operation: { status: 'CLOSED', activatedAt: OPENED } }))
		expect(screen.queryByTestId('operation-opened-banner')).toBeNull()
	})
})
