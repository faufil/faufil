import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider, notifyManager, useQuery } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type PlannedEndOperation, operationRefetchInterval } from '@/lib/operation-planned-end'

// The banner under the Operation header (design-refs/1962-essai-24h, 07-pendant).
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('./operation-export-dialog', () => ({
	OperationExportDialog: ({ label }: { label: string }) => <button type="button">{label}</button>,
}))

const { I18nextProvider } = await import('react-i18next')
const { OperationEndBanner } = await import('./operation-end-banner')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const MINUTE = 60_000
const NOW = new Date(2026, 11, 24, 13, 45).getTime()
const at = (minutes: number) => new Date(NOW + minutes * MINUTE).toISOString()

beforeEach(() => {
	vi.useFakeTimers()
	vi.setSystemTime(NOW)
})
afterEach(() => {
	vi.useRealTimers()
})

type Operation = PlannedEndOperation & { id: string; owningOrganizationId: string | null }
const active = (endInMinutes: number): Operation => ({
	id: 'op-1',
	owningOrganizationId: 'org-1',
	status: 'ACTIVE',
	plannedEndAt: at(endInMinutes),
	closedAt: null,
})
const closedAtEnd: Operation = { ...active(-5), status: 'CLOSED', closedAt: at(-2) }

function renderBanner(operation: Operation, { trial = true, canExport = true } = {}) {
	return render(
		<I18nextProvider i18n={i18n}>
			<OperationEndBanner operation={operation} trial={trial} canExport={canExport} />
		</I18nextProvider>,
	)
}

const lastHourText = /Clôture automatique à .*Prévenez votre équipe/

describe('OperationEndBanner, last hour', () => {
	it('shows nothing 61 minutes before the planned end', () => {
		renderBanner(active(61))
		expect(screen.queryByTestId('operation-end-banner-last-hour')).toBeNull()
	})
	it('warns 59 minutes before, with the export for who may export', () => {
		renderBanner(active(59))
		const banner = screen.getByTestId('operation-end-banner-last-hour')
		expect(banner.textContent).toMatch(lastHourText)
		expect(banner.textContent).toContain('14:44')
		expect(screen.getByRole('button', { name: 'Exporter les données' })).toBeTruthy()
	})
	it('has no export button for who may not export', () => {
		renderBanner(active(59), { canExport: false })
		expect(screen.getByTestId('operation-end-banner-last-hour')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Exporter les données' })).toBeNull()
	})
	it('stays after the planned end, until the sweep closes it', () => {
		renderBanner(active(-1))
		expect(screen.getByTestId('operation-end-banner-last-hour').textContent).toMatch(lastHourText)
	})
	it('appears by itself when the last hour starts on an open screen', () => {
		renderBanner(active(60.2))
		expect(screen.queryByTestId('operation-end-banner-last-hour')).toBeNull()
		act(() => vi.advanceTimersByTime(30_000))
		expect(screen.getByTestId('operation-end-banner-last-hour')).toBeTruthy()
	})
})

describe('OperationEndBanner, closed', () => {
	it('points a trial to its Operations page once closed at the planned end', () => {
		renderBanner(closedAtEnd)
		const banner = screen.getByTestId('operation-end-banner-closed')
		expect(banner.textContent).toBe(
			"L'Opération est clôturée. Vous pouvez la relire, ou en créer une autre.Voir la suite",
		)
		expect(screen.getByRole('link', { name: 'Voir la suite' }).getAttribute('href')).toBe(
			'/organizations/$organizationId/operations',
		)
	})
	it('only says it is closed outside a trial', () => {
		renderBanner(closedAtEnd, { trial: false })
		expect(screen.getByTestId('operation-end-banner-closed').textContent).toBe(
			"L'Opération est clôturée.",
		)
		expect(screen.queryByRole('link')).toBeNull()
	})
	it('shows nothing for an Operation closed by hand before its planned end', () => {
		renderBanner({ ...closedAtEnd, closedAt: at(-120) })
		expect(screen.queryByTestId('operation-end-banner-closed')).toBeNull()
	})
	it('shows nothing for an Operation without a planned end', () => {
		renderBanner({ ...active(0), plannedEndAt: null })
		expect(screen.queryByRole('status')).toBeNull()
	})
})

describe('an open screen after the automatic closure', () => {
	// The workspace's `operation.get` options, with a server that closes the Operation
	// between two reads, as the sweep does.
	function Screen({ fetchOperation }: { fetchOperation: () => Promise<Operation> }) {
		const { data } = useQuery({
			queryKey: ['operation'],
			queryFn: fetchOperation,
			refetchInterval: (query) => operationRefetchInterval(query.state.data, Date.now()),
		})
		return data ? <OperationEndBanner operation={data} trial canExport /> : null
	}

	it('turns to the closed state without a reload', async () => {
		// react-query batches its notifications through a timer, which fake timers hold back.
		notifyManager.setScheduler((callback) => callback())
		let server: Operation = active(1)
		const fetchOperation = vi.fn(async () => server)
		render(
			<QueryClientProvider client={new QueryClient()}>
				<I18nextProvider i18n={i18n}>
					<Screen fetchOperation={fetchOperation} />
				</I18nextProvider>
			</QueryClientProvider>,
		)
		await act(() => vi.advanceTimersByTimeAsync(0))
		expect(screen.getByTestId('operation-end-banner-last-hour')).toBeTruthy()

		// The planned end passes: one read, still open, then every 30 s.
		await act(() => vi.advanceTimersByTimeAsync(MINUTE + 1_000))
		expect(fetchOperation).toHaveBeenCalledTimes(2)
		expect(screen.getByTestId('operation-end-banner-last-hour')).toBeTruthy()

		server = { ...server, status: 'CLOSED', closedAt: new Date().toISOString() }
		await act(() => vi.advanceTimersByTimeAsync(30_000))
		expect(fetchOperation).toHaveBeenCalledTimes(3)
		expect(screen.getByTestId('operation-end-banner-closed')).toBeTruthy()

		// Closed: no more reads.
		await act(() => vi.advanceTimersByTimeAsync(5 * MINUTE))
		expect(fetchOperation).toHaveBeenCalledTimes(3)
	})
})
