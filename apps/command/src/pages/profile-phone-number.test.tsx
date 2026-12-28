import type { MyPhoneNumber } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

let data: { mine: MyPhoneNumber; offered: boolean }
const mutateAsync = vi.fn(() => Promise.resolve())
vi.mock('@tanstack/react-query', () => ({
	useQuery: ({ key }: { key: 'mine' | 'offered' }) => ({ data: data[key] }),
	useMutation: () => ({ mutateAsync, isPending: false }),
	useQueryClient: () => ({ setQueryData: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		account: {
			phoneNumber: { queryOptions: () => ({ key: 'mine' }), queryKey: () => ['mine'] },
			phoneNumberOffered: { queryOptions: () => ({ key: 'offered' }) },
			updatePhoneNumber: { mutationOptions: () => ({}) },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { MyPhoneNumberCard } = await import('./profile-phone-number')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => mutateAsync.mockClear())

function renderCard(mine: MyPhoneNumber, offered: boolean) {
	data = { mine, offered }
	return render(
		<I18nextProvider i18n={i18n}>
			<MyPhoneNumberCard />
		</I18nextProvider>,
	)
}

const NONE = { phoneNumber: null, shared: false }
const MINE = { phoneNumber: '+33639984567', shared: false }

// « Mon numéro » shows only when an Operation offers it, or a number is already there.
describe('MyPhoneNumberCard', () => {
	it('is not shown when no Operation has « SMS entre équipiers » and no number is filled', () => {
		const { container } = renderCard(NONE, false)
		expect(container.textContent).toBe('')
	})

	it('stays while a number is filled, so it can be removed', async () => {
		renderCard(MINE, false)
		await userEvent.click(screen.getByRole('button', { name: 'Retirer mon numéro' }))
		expect(mutateAsync).toHaveBeenCalledWith({ phoneNumber: null })
	})

	it('saves the number, and offers sharing only once there is one', async () => {
		renderCard(NONE, true)
		expect((screen.getByRole('switch') as HTMLButtonElement).disabled).toBe(true)
		expect(screen.queryByRole('button', { name: 'Retirer mon numéro' })).toBeNull()
		await userEvent.type(screen.getByLabelText('Téléphone, facultatif'), '6 39 98 45 67{Enter}')
		expect(mutateAsync).toHaveBeenCalledWith({ phoneNumber: '+33639984567' })
	})

	it('shares the number with the switch', async () => {
		renderCard(MINE, true)
		await userEvent.click(screen.getByRole('switch'))
		expect(mutateAsync).toHaveBeenCalledWith({ shared: true })
	})
})
