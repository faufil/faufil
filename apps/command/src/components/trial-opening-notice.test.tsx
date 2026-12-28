import { TRIAL_OPERATION_DURATION_MS } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { act, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The opening window of a trial Operation (design-refs/1962-essai-24h, 05-depart).
const data: Record<string, unknown> = {}
vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string; enabled?: boolean }) => ({
		data: options.enabled === false ? undefined : data[options.key],
	}),
}))
vi.mock('@/lib/trpc', () => {
	const query = (key: string) => ({
		queryOptions: (_input: unknown, options?: { enabled?: boolean }) => ({ key, ...options }),
	})
	return {
		useTRPC: () => ({
			operation: { get: query('operation') },
			organization: { get: query('organization') },
			asset: { list: query('assets') },
			operationMember: { list: query('members') },
			operationInvitation: { list: query('invitations') },
		}),
	}
})

const { I18nextProvider } = await import('react-i18next')
const { TrialOpeningNotice, useTrialOpening } = await import('./trial-opening-notice')
const { OperationStatusChangeDialog } = await import('./operation-status-change-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

// Wednesday 23 December 2026, 14:33: the Operation ends tomorrow, Thursday, at 14:33.
const NOW = new Date(2026, 11, 23, 14, 33, 10).getTime()
beforeEach(() => {
	vi.useFakeTimers()
	vi.setSystemTime(NOW)
})
afterEach(() => {
	vi.useRealTimers()
})

const opening = { assetCount: 3, joinedCount: 6, invitedCount: 8, perimeterDefined: true }
const clock = (ms: number) =>
	new Intl.DateTimeFormat('fr', { timeStyle: 'short' }).format(new Date(ms))

function renderNotice(value = opening) {
	return render(
		<I18nextProvider i18n={i18n}>
			<TrialOpeningNotice opening={value} />
		</I18nextProvider>,
	)
}

describe('TrialOpeningNotice', () => {
	it('announces the click plus 24 hours, the hour the server will stamp', () => {
		renderNotice()
		const notice = screen.getByTestId('trial-opening-notice')
		expect(notice.textContent).toContain(
			"L'Opération se terminera demain, jeudi 24 décembre, à 14:33. Vous pourrez la clôturer avant.",
		)
		// The server stamps `activatedAt` + 24 h on the opening (trialPlannedEndForUpdate).
		const plannedEndAt = NOW + TRIAL_OPERATION_DURATION_MS
		expect(notice.textContent).toContain(clock(plannedEndAt))
	})
	it('moves the hour on while the window stays open', () => {
		renderNotice()
		act(() => vi.advanceTimersByTime(60_000))
		expect(screen.getByTestId('trial-opening-notice').textContent).toContain('à 14:34.')
	})
	it('lists the Moyens, who joined out of who was invited, and the offline area', () => {
		renderNotice()
		const rows = screen.getAllByRole('definition').map((cell) => cell.textContent)
		expect(rows).toEqual(['3', '6 sur 8 invitées', 'Définie'])
	})
	it('says when the offline area is not set', () => {
		renderNotice({ ...opening, perimeterDefined: false })
		expect(screen.getByText('Non définie')).toBeTruthy()
	})
})

describe('OperationStatusChangeDialog, opening', () => {
	function renderDialog(props: Partial<Parameters<typeof OperationStatusChangeDialog>[0]>) {
		return render(
			<I18nextProvider i18n={i18n}>
				<OperationStatusChangeDialog
					open
					onOpenChange={() => {}}
					transition={{ from: 'PREPARING', to: 'ACTIVE' }}
					isPending={false}
					onConfirm={() => {}}
					{...props}
				/>
			</I18nextProvider>,
		)
	}
	it('shows the 24 hours and the readiness of a trial, with « Plus tard » and « Ouvrir »', () => {
		renderDialog({ trialOpening: opening })
		expect(screen.getByTestId('trial-opening-notice')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Plus tard' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Ouvrir' })).toBeTruthy()
	})
	it('stays as before outside a trial', () => {
		renderDialog({ trialOpening: null })
		expect(screen.queryByTestId('trial-opening-notice')).toBeNull()
		expect(screen.getByRole('button', { name: 'Annuler' })).toBeTruthy()
	})
	it('says nothing of the 24 hours when closing', () => {
		renderDialog({ trialOpening: opening, transition: { from: 'ACTIVE', to: 'CLOSED' } })
		expect(screen.queryByTestId('trial-opening-notice')).toBeNull()
	})
})

describe('useTrialOpening', () => {
	beforeEach(() => {
		data.operation = { owningOrganizationId: 'org-1', perimeter: null }
		data.assets = [{}, {}, {}]
		data.members = [{}, {}]
		data.invitations = [{}]
	})
	it('counts the pending invitations among the invited', () => {
		data.organization = { tier: 'TRIAL' }
		const { result } = renderHook(() => useTrialOpening('op-1', true))
		expect(result.current).toEqual({
			assetCount: 3,
			joinedCount: 2,
			invitedCount: 3,
			perimeterDefined: false,
		})
	})
	it('is null outside a trial, or while the window is not about to open', () => {
		data.organization = { tier: 'FREE' }
		expect(renderHook(() => useTrialOpening('op-1', true)).result.current).toBeNull()
		data.organization = { tier: 'TRIAL' }
		expect(renderHook(() => useTrialOpening('op-1', false)).result.current).toBeNull()
	})
})
