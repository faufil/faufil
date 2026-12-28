import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { JoinLinkRow } from './rows'

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		operation: {
			get: {
				queryOptions: () => ({
					queryKey: ['operation.get'],
					queryFn: async () => ({ name: 'Comptage Wetlands' }),
				}),
			},
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { JoinLinkReadyDialog } = await import('./join-link-ready-dialog')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const link: JoinLinkRow = {
	id: '33333333-3333-3333-3333-333333333333',
	operationId: '11111111-1111-1111-1111-111111111111',
	organizationId: '22222222-2222-2222-2222-222222222222',
	role: 'MEMBER',
	attachToOrganization: true,
	revokedAt: null,
	createdBy: null,
	createdAt: '2026-12-23T15:40:00.000Z',
	updatedAt: '2026-12-23T15:40:00.000Z',
	createdByEmail: null,
	createdByName: null,
	joinedCount: 0,
}

function renderDialog(onOpenChange = vi.fn()) {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<JoinLinkReadyDialog
					link={link}
					organizationName="Secours du Val"
					onOpenChange={onOpenChange}
				/>
			</I18nextProvider>
		</QueryClientProvider>,
	)
	return onOpenChange
}

describe('JoinLinkReadyDialog', () => {
	it('says the code is valid until the operation closes', () => {
		renderDialog()
		expect(screen.getByText("Valable jusqu'à la clôture")).toBeTruthy()
	})

	it('Escape closes the full-screen view without closing the dialog', async () => {
		const onOpenChange = renderDialog()
		const fullscreenButton = await screen.findByRole('button', { name: 'Plein écran' })
		await vi.waitFor(() => expect(fullscreenButton.hasAttribute('disabled')).toBe(false))
		fireEvent.click(fullscreenButton)
		expect(screen.getByTestId('join-link-fullscreen')).toBeTruthy()
		expect(await screen.findByText('Comptage Wetlands', { selector: 'p' })).toBeTruthy()

		fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

		expect(screen.queryByTestId('join-link-fullscreen')).toBeNull()
		expect(onOpenChange).not.toHaveBeenCalled()
		expect(screen.getByText('QR code prêt')).toBeTruthy()
	})

	it('a click on the full-screen view closes it and keeps the dialog', async () => {
		const onOpenChange = renderDialog()
		const fullscreenButton = await screen.findByRole('button', { name: 'Plein écran' })
		await vi.waitFor(() => expect(fullscreenButton.hasAttribute('disabled')).toBe(false))
		fireEvent.click(fullscreenButton)
		fireEvent.click(screen.getByTestId('join-link-fullscreen'))

		expect(screen.queryByTestId('join-link-fullscreen')).toBeNull()
		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('a second Escape, once full screen is closed, closes the dialog as before', async () => {
		const onOpenChange = renderDialog()
		fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('mounts the print sheet with the operation, the role and the validity', async () => {
		renderDialog()
		const sheet = await screen.findByTestId('join-link-print-sheet')
		await vi.waitFor(() => expect(sheet.textContent).toContain('Comptage Wetlands'))
		expect(sheet.textContent).toContain('Scannez avec l')
		expect(sheet.textContent).toContain('Secours du Val')
		expect(sheet.textContent).toContain('Rôle : Membre')
		expect(sheet.textContent).toContain("Valable jusqu'à la clôture")
	})
})
