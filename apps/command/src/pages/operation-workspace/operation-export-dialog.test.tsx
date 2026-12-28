import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The « Exporter » dialog: the boxes ticked are the data asked of the route,
// the names box starts unticked on every opening, a refusal keeps the dialog open.
const checkOperationExport = vi.fn()
const startBrowserDownload = vi.fn()
vi.mock('@/lib/operation-export-api', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/operation-export-api')>()),
	checkOperationExport: (...args: unknown[]) => checkOperationExport(...args),
	startBrowserDownload: (url: string) => startBrowserDownload(url),
}))

const { I18nextProvider } = await import('react-i18next')
const { OperationDataCard, OperationExportDialog } = await import('./operation-export-dialog')

const i18n = createI18nInstance('fr')
const OPERATION_ID = '11111111-1111-1111-1111-111111111111'

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	checkOperationExport.mockReset().mockResolvedValue(null)
	startBrowserDownload.mockReset()
})

function renderDialog() {
	render(
		<I18nextProvider i18n={i18n}>
			<OperationExportDialog operationId={OPERATION_ID} />
		</I18nextProvider>,
	)
	return screen.getByRole('button', { name: 'Exporter…' })
}

function box(name: string) {
	return screen.getByRole('checkbox', { name: new RegExp(name) }) as HTMLInputElement
}

const DATA_LABELS = ['Traces des Moyens', 'POI', 'Zones', 'Positions', 'Affectations', 'Dépêches']

describe('OperationExportDialog', () => {
	it('opens with every data ticked and the names unticked, even after they were ticked', async () => {
		const user = userEvent.setup()
		const trigger = renderDialog()
		await user.click(trigger)
		for (const label of DATA_LABELS) expect(box(`^${label}`).checked).toBe(true)
		expect(box('Inclure les noms').checked).toBe(false)

		await user.click(box('Inclure les noms'))
		await user.click(screen.getByRole('button', { name: 'Annuler' }))
		await user.click(trigger)
		expect(box('Inclure les noms').checked).toBe(false)
	})

	it('asks the route for exactly the data ticked, downloads, closes and gives focus back', async () => {
		const user = userEvent.setup()
		const trigger = renderDialog()
		await user.click(trigger)
		await user.click(box('^Traces des Moyens'))
		await user.click(box('^Positions'))
		await user.click(box('Inclure les noms'))
		await user.click(screen.getByRole('button', { name: 'Exporter' }))

		const data = ['poi', 'zones', 'affectations', 'depeches']
		expect(checkOperationExport).toHaveBeenCalledWith(OPERATION_ID, data, true)
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
		expect(startBrowserDownload).toHaveBeenCalledWith(
			`/api/operation-export/${OPERATION_ID}?data=poi%2Czones%2Caffectations%2Cdepeches&names=1`,
		)
		await waitFor(() => expect(document.activeElement).toBe(trigger))
	})

	it('cannot export with nothing ticked', async () => {
		const user = userEvent.setup()
		await user.click(renderDialog())
		for (const label of DATA_LABELS) await user.click(box(`^${label}`))
		expect((screen.getByRole('button', { name: 'Exporter' }) as HTMLButtonElement).disabled).toBe(
			true,
		)
	})

	// The section passes `canManageOps`, whatever the Operation's state.
	it('shows the « Données » card only to who may export', () => {
		const { unmount } = render(
			<I18nextProvider i18n={i18n}>
				<OperationDataCard operationId={OPERATION_ID} canExport={true} />
			</I18nextProvider>,
		)
		expect(screen.getByText('Données')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Exporter…' })).toBeTruthy()
		unmount()

		render(
			<I18nextProvider i18n={i18n}>
				<OperationDataCard operationId={OPERATION_ID} canExport={false} />
			</I18nextProvider>,
		)
		expect(screen.queryByText('Données')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Exporter…' })).toBeNull()
	})

	it('shows a refusal and stays open, without downloading', async () => {
		checkOperationExport.mockResolvedValue('TOO_MANY_EXPORTS')
		const user = userEvent.setup()
		await user.click(renderDialog())
		await user.click(screen.getByRole('button', { name: 'Exporter' }))

		expect(await screen.findByRole('alert')).toHaveProperty(
			'textContent',
			'Deux exports sont déjà en cours. Réessayez dans un moment.',
		)
		expect(screen.getByRole('dialog')).toBeTruthy()
		expect(startBrowserDownload).not.toHaveBeenCalled()
	})
})
