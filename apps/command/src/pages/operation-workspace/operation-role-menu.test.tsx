import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The Rôle cell of Participants (design-refs/2280-parametrage, 04-participants).
const mutateAsync = vi.fn(async () => ({}))

vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutateAsync, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/trpc', () => {
	const procedure = { queryKey: () => [], mutationOptions: () => ({}) }
	return { useTRPC: () => ({ operationMember: { list: procedure, updateRole: procedure } }) }
})

const { I18nextProvider } = await import('react-i18next')
const { MemberRoleMenu, needsRoleConfirmation } = await import('./operation-role-menu')
const { onlyHumanAdmin } = await import('./operation-only-admin')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => mutateAsync.mockClear())

function renderMenu({
	role = 'MEMBER',
	isSelf = false,
	onlyAdmin = false,
}: { role?: string; isSelf?: boolean; onlyAdmin?: boolean } = {}) {
	const member = { userId: 'u-1', userName: 'Bastien Oller', role }
	render(
		<I18nextProvider i18n={i18n}>
			<MemberRoleMenu
				operationId="op-1"
				member={member as never}
				isSelf={isSelf}
				onlyAdmin={onlyAdmin}
			/>
		</I18nextProvider>,
	)
	return screen.getByRole('button', { name: /, rôle de Bastien Oller$/ })
}

describe('MemberRoleMenu', () => {
	it('lists the five roles with one line each, and works from the keyboard', async () => {
		const user = userEvent.setup()
		const trigger = renderMenu()
		trigger.focus()
		await user.keyboard('{Enter}')
		const items = await screen.findAllByRole('menuitemradio')
		expect(items.map((item) => item.textContent)).toEqual([
			"AdminGère toute l'opération",
			'ÉditeurGère les moyens de son organisation',
			"MembreSur le terrain, avec l'app",
			'ActeurSur le terrain, mêmes droits que Membre',
			'ObservateurConsulte sans rien modifier',
		])
		await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')
		await waitFor(() =>
			expect(mutateAsync).toHaveBeenCalledWith({
				operationId: 'op-1',
				userId: 'u-1',
				role: 'OBSERVER',
			}),
		)
		expect(await screen.findByText('Enregistré')).toBeTruthy()
	})

	it('asks before giving the Admin role', async () => {
		const user = userEvent.setup()
		await user.click(renderMenu())
		await user.click(await screen.findByRole('menuitemradio', { name: /^Admin/ }))
		expect(await screen.findByText('Donner le rôle Admin à Bastien Oller ?')).toBeTruthy()
		expect(mutateAsync).not.toHaveBeenCalled()
		await user.click(screen.getByRole('button', { name: 'Donner le rôle Admin' }))
		await waitFor(() =>
			expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ role: 'ADMIN' })),
		)
	})

	it('asks before an Admin changes their own role, and Annuler keeps it', async () => {
		const user = userEvent.setup()
		await user.click(renderMenu({ role: 'ADMIN', isSelf: true }))
		await user.click(await screen.findByRole('menuitemradio', { name: /^Éditeur/ }))
		expect(await screen.findByText('Passer Éditeur ?')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Annuler' }))
		expect(mutateAsync).not.toHaveBeenCalled()
	})

	it('changes another role at once', async () => {
		const user = userEvent.setup()
		await user.click(renderMenu({ role: 'OBSERVER' }))
		await user.click(await screen.findByRole('menuitemradio', { name: /^Membre/ }))
		await waitFor(() =>
			expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ role: 'MEMBER' })),
		)
		expect(screen.queryByRole('alertdialog')).toBeNull()
	})

	it('the only Admin sees why the other roles are off', async () => {
		const user = userEvent.setup()
		await user.click(renderMenu({ role: 'ADMIN', isSelf: true, onlyAdmin: true }))
		expect(
			await screen.findByText(
				"Il n'y a pas d'autre Admin. Donnez ce rôle à une autre personne avant de changer le vôtre.",
			),
		).toBeTruthy()
		const disabled = screen
			.getAllByRole('menuitemradio')
			.filter((item) => item.getAttribute('aria-disabled') === 'true')
		expect(disabled).toHaveLength(4)
	})
})

describe('needsRoleConfirmation', () => {
	it('asks for giving Admin or leaving it yourself, nothing else', () => {
		expect(needsRoleConfirmation('MEMBER', 'ADMIN', false)).toBe(true)
		expect(needsRoleConfirmation('ADMIN', 'EDITOR', true)).toBe(true)
		expect(needsRoleConfirmation('ADMIN', 'EDITOR', false)).toBe(false)
		expect(needsRoleConfirmation('MEMBER', 'OBSERVER', true)).toBe(false)
		expect(needsRoleConfirmation('ADMIN', 'ADMIN', true)).toBe(false)
	})
})

describe('onlyHumanAdmin', () => {
	const person = (userId: string, role: string, extra: object = {}) =>
		({ userId, role, isPublicLinkService: false, isAgent: false, ...extra }) as never

	it('names the one human Admin, never an Agent', () => {
		expect(onlyHumanAdmin([person('a', 'ADMIN'), person('bot', 'ADMIN', { isAgent: true })])).toBe(
			'a',
		)
		expect(onlyHumanAdmin([person('a', 'ADMIN'), person('b', 'ADMIN')])).toBeNull()
		expect(onlyHumanAdmin([person('a', 'MEMBER')])).toBeNull()
	})
})
