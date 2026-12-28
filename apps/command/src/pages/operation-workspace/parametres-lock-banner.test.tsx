import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ParametresSection } from './parametres-sections'

const mutate = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))
vi.mock('sonner', () => ({ toast: vi.fn() }))

type Role = 'ADMIN' | 'EDITOR' | 'MEMBER'
let workspace: Record<string, unknown> = {}
vi.mock('./workspace-context', () => ({ useOperationWorkspace: () => workspace }))

const { I18nextProvider } = await import('react-i18next')
const { ParametresLockBanner } = await import('./parametres-lock-banner')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function setWorkspace(role: Role, status: 'ACTIVE' | 'CLOSED', tier = 'PAID') {
	workspace = {
		operationId: 'op-1',
		operation: { status, closedAt: status === 'CLOSED' ? '2026-12-23T10:00:00.000Z' : null },
		organization: { tier },
		members: [],
		readOnly: false,
		canManageOps: role !== 'MEMBER',
		isOperationAdmin: role === 'ADMIN',
	}
}

function renderBanner(section: ParametresSection) {
	return render(
		<I18nextProvider i18n={i18n}>
			<ParametresLockBanner section={section} />
		</I18nextProvider>,
	)
}

const reopen = () => screen.queryByRole('button', { name: "Rouvrir l'Opération" })

describe('ParametresLockBanner', () => {
	beforeEach(() => mutate.mockClear())

	it('says nothing to an Admin of an open Operation', () => {
		setWorkspace('ADMIN', 'ACTIVE')
		const { container } = renderBanner('securite')
		expect(container.textContent).toBe('')
	})

	it('dates a closed Operation and lets an Admin reopen it, after the confirmation', () => {
		setWorkspace('ADMIN', 'CLOSED')
		renderBanner('securite')
		expect(screen.getByRole('note').querySelector('p')?.textContent).toBe(
			'Opération clôturée le 23 déc. 2026. Les réglages sont en lecture seule.',
		)
		fireEvent.click(reopen() as HTMLElement)
		expect(mutate).not.toHaveBeenCalled()
		fireEvent.click(screen.getByRole('button', { name: 'Rouvrir' }))
		expect(mutate).toHaveBeenCalledWith({ id: 'op-1', status: 'ACTIVE' })
	})

	it.each(['EDITOR', 'MEMBER'] as const)('offers no reopening to a %s', (role) => {
		setWorkspace(role, 'CLOSED')
		renderBanner('moyens')
		expect(screen.getByRole('note').textContent).toContain('Opération clôturée')
		expect(reopen()).toBeNull()
	})

	it('offers no reopening of a closed trial Operation', () => {
		setWorkspace('ADMIN', 'CLOSED', 'TRIAL')
		renderBanner('general')
		expect(reopen()).toBeNull()
	})

	it('tells a Membre who changes the settings', () => {
		setWorkspace('MEMBER', 'ACTIVE')
		renderBanner('types-poi')
		expect(screen.getByRole('note').textContent).toBe(
			'Lecture seule. Seuls les Admin et Éditeurs changent ces réglages.',
		)
	})

	it('tells an Éditeur that an Admin section is the Admin’s, and says nothing on Moyens', () => {
		setWorkspace('EDITOR', 'ACTIVE')
		const { unmount } = renderBanner('autorisations')
		expect(screen.getByRole('note').textContent).toBe(
			'Lecture seule. Seuls les Admin changent ces réglages.',
		)
		unmount()
		const { container } = renderBanner('moyens')
		expect(container.textContent).toBe('')
	})

	it('tells an Éditeur on SOS et solo that only the other settings are the Admin’s', () => {
		setWorkspace('EDITOR', 'ACTIVE')
		renderBanner('securite')
		expect(screen.getByRole('note').textContent).toBe(
			'Seuls les Admin changent les autres réglages.',
		)
	})

	it('keeps the whole-section line for a Membre on SOS et solo', () => {
		setWorkspace('MEMBER', 'ACTIVE')
		renderBanner('securite')
		expect(screen.getByRole('note').textContent).toBe(
			'Lecture seule. Seuls les Admin changent ces réglages.',
		)
	})
})
