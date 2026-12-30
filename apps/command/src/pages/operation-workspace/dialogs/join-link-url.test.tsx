import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { JoinLinkRow } from './rows'

const SELF_HOSTED_API = 'https://api.secours-du-val.example'

vi.mock('@/lib/runtime-config', () => ({ API_URL: 'https://api.secours-du-val.example' }))

// The QR image shows the address it encodes, so the test can read it.
vi.mock('./join-link-qr', () => ({
	useJoinLinkQrImage: (joinUrl: string | null) => (joinUrl ? `qr:${joinUrl}` : null),
}))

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
		operationJoinLink: {
			list: {
				queryKey: () => ['operationJoinLink.list'],
				queryOptions: () => ({
					queryKey: ['operationJoinLink.list'],
					queryFn: async () => [link],
				}),
			},
			create: { mutationOptions: () => ({ mutationFn: async () => link }) },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { JoinLinkReadyDialog } = await import('./join-link-ready-dialog')
const { AddPeopleQrView } = await import('../add-people/add-people-qr-view')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(cleanup)

function renderWithProviders(node: ReactNode) {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>{node}</I18nextProvider>
		</QueryClientProvider>,
	)
}

// What the window encodes in its QR code and what "Copier le lien" copies.
async function addresses() {
	const writeText = vi.fn(async (_text: string) => {})
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
	const image = await vi.waitFor(() => {
		const found = document.querySelector('img[src^="qr:"]')
		if (!found) throw new Error('no join link QR code yet')
		return found
	})
	// « QR code prêt » also offers to copy the install link: keep the join link only.
	for (const button of await screen.findAllByRole('button', { name: 'Copier le lien' })) {
		fireEvent.click(button)
	}
	await vi.waitFor(() => expect(writeText).toHaveBeenCalled())
	const copied = writeText.mock.calls
		.map(([text]) => text)
		.filter((text) => text.includes('/join?'))
	expect(copied).toHaveLength(1)
	return { qr: image.getAttribute('src')?.replace(/^qr:/, ''), copied: copied[0] }
}

describe('join link address on a self-hosted server', () => {
	it('« Ajouter des personnes » and « QR code prêt » give the same address, with this API', async () => {
		renderWithProviders(
			<JoinLinkReadyDialog link={link} organizationName="Secours du Val" onOpenChange={vi.fn()} />,
		)
		const fromDialog = await addresses()
		cleanup()

		renderWithProviders(
			<AddPeopleQrView
				operationId={link.operationId}
				operationName="Comptage Wetlands"
				organizationName="Secours du Val"
				choice={{
					role: link.role,
					organizationId: link.organizationId,
					attachToOrganization: link.attachToOrganization,
				}}
			/>,
		)
		const fromAddPeople = await addresses()

		expect(fromDialog.qr).toBe(fromDialog.copied)
		expect(fromAddPeople).toEqual(fromDialog)
		expect(fromAddPeople.qr).toContain(encodeURIComponent(SELF_HOSTED_API))
	})

	it('no other code in the app builds a join link address without the server', () => {
		const sources = import.meta.glob('/src/**/*.{ts,tsx}', {
			query: '?raw',
			import: 'default',
			eager: true,
		}) as Record<string, string>
		const callers = Object.entries(sources)
			.filter(([path]) => !path.endsWith('.test.ts') && !path.endsWith('.test.tsx'))
			.filter(([, source]) => source.includes('buildOperationJoinLinkUrl('))
			.map(([path]) => path)
		expect(callers).toEqual(['/src/pages/operation-workspace/dialogs/join-link-url.ts'])
	})
})
