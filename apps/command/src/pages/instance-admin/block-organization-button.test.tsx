import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// « Bloquer l'Organisation » on the sheet of a TRIAL Organization, « Débloquer »
// once blocked, whatever the Palier.
let warnings: unknown
const mutate = vi.fn()

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: warnings }),
	useMutation: () => ({ mutate, reset: vi.fn(), isPending: false, isError: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/trpc', () => {
	const procedure = { mutationOptions: () => ({}), queryOptions: () => ({}), queryKey: () => [] }
	return {
		useTRPC: () => ({
			instanceAdmin: {
				blockOrganization: procedure,
				unblockOrganization: procedure,
				getOrganizationBlockWarnings: procedure,
				getOrganization: procedure,
			},
		}),
	}
})

const { I18nextProvider } = await import('react-i18next')
const { BlockOrganizationButton } = await import('./block-organization-button')

type Target = Parameters<typeof BlockOrganizationButton>[0]['organization']
const trial: Target = { id: 'org-1', name: 'Club', tier: 'TRIAL', blockedAt: null }

function renderButton(organization: Target) {
	return render(
		<I18nextProvider i18n={createI18nInstance('fr')}>
			<BlockOrganizationButton organization={organization} />
		</I18nextProvider>,
	)
}

afterEach(() => {
	warnings = undefined
	mutate.mockReset()
})

describe('BlockOrganizationButton', () => {
	it('is absent for a FREE or PAID Organization that is not blocked', () => {
		for (const tier of ['FREE', 'PAID'] as const) {
			const { container, unmount } = renderButton({ ...trial, tier })
			expect(container.innerHTML).toBe('')
			unmount()
		}
	})

	it('names what the block closes and asks for a reason before sending it', () => {
		warnings = { openOperations: 1, soloOutings: 1, alerts: 2 }
		renderButton(trial)
		fireEvent.click(screen.getByRole('button', { name: "Bloquer l'Organisation" }))

		screen.getByText(/L'Opération ouverte sera clôturée/)
		screen.getByText('1 Sortie en solo en cours prendra fin. 2 Alertes resteront ouvertes.')
		const confirm = screen.getByRole('button', { name: 'Bloquer' })
		expect((confirm as HTMLButtonElement).disabled).toBe(true)

		fireEvent.change(screen.getByLabelText('Motif'), { target: { value: '  Suivi abusif  ' } })
		fireEvent.click(confirm)
		expect(mutate).toHaveBeenCalledWith({ organizationId: 'org-1', reason: 'Suivi abusif' })
	})

	it('offers to unblock a blocked Organization, even after it left TRIAL', () => {
		renderButton({ ...trial, tier: 'FREE', blockedAt: new Date('2026-12-28') })
		expect(screen.queryByRole('button', { name: "Bloquer l'Organisation" })).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Débloquer' }))
		fireEvent.change(screen.getByLabelText('Motif'), { target: { value: 'Levé' } })
		fireEvent.click(screen.getAllByRole('button', { name: 'Débloquer' }).at(-1) as HTMLElement)
		expect(mutate).toHaveBeenCalledWith({ organizationId: 'org-1', reason: 'Levé' })
	})
})
