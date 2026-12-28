import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { SmsPageRecord } from './sms-record-card'

vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: vi.fn(), isPending: false, isSuccess: false }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ alert: { acknowledge: { mutationOptions: () => ({}) } } }),
}))
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/operations">{children}</a>,
}))
vi.mock('../operation-workspace/place-by-coordinates/coordinate-preview-map', () => ({
	CoordinatePreviewMap: () => null,
}))

const { I18nextProvider } = await import('react-i18next')
const { SmsRecordCard } = await import('./sms-record-card')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const SOS: SmsPageRecord = {
	index: 0,
	kind: 'sos',
	asset: { id: '0b6c2a8e-4b8a-4a5e-9a37-2f0d6c1b5e11', name: 'Patrouille Valcroissant' },
	authorName: 'Marion Peyre',
	at: new Date(Date.now() - 4 * 60_000).toISOString(),
	position: { lat: 44.73912, lon: 5.4221, accuracyMeters: 8 },
	message: null,
	newerOnMap: null,
	alertId: null,
	received: null,
	blockedBy: null,
}

function renderCard(record: SmsPageRecord, onConfirm = vi.fn()) {
	render(
		<I18nextProvider i18n={i18n}>
			<SmsRecordCard
				record={record}
				operationId="operation"
				result={undefined}
				pending={false}
				onConfirm={onConfirm}
			/>
		</I18nextProvider>,
	)
	return onConfirm
}

// Screens 07 and 09 of docs/design-refs/2322-sms.
describe('SmsRecordCard', () => {
	it('shows a SOS and confirms it only on the button', async () => {
		const onConfirm = renderCard(SOS)
		expect(screen.getByRole('heading', { name: 'SOS reçu par SMS' })).toBeTruthy()
		expect(screen.getByText('44.73912, 5.42210 · à 8 m près')).toBeTruthy()
		expect(onConfirm).not.toHaveBeenCalled()
		await userEvent.click(
			screen.getByRole('button', { name: "Ouvrir l'Alerte et placer le Moyen" }),
		)
		expect(onConfirm).toHaveBeenCalledOnce()
	})

	it('keeps an older position in the Journal', () => {
		const newerOnMap = new Date().toISOString()
		renderCard({ ...SOS, kind: 'position', newerOnMap })
		expect(screen.getByText(/La carte a déjà une position plus récente/)).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Garder dans le Journal' })).toBeTruthy()
	})

	it('gives the reason instead of « Confirmer »', () => {
		renderCard({ ...SOS, blockedBy: 'badSignature', authorName: null })
		expect(screen.getByText(/Signature invalide/)).toBeTruthy()
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('says a SOS already arrived and leads to its Alerte', () => {
		renderCard({ ...SOS, alertId: '7d1f2f4e-2a7c-4c62-9d0b-1f2a3b4c5d6e' })
		expect(screen.getByText('Ce SOS est déjà arrivé.')).toBeTruthy()
		expect(screen.getByText("Ouvrir l'Alerte")).toBeTruthy()
	})
})
