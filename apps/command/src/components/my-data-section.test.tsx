import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Télécharger mes données »: the check passes, the browser downloads the zip;
// it refuses, the page says why and nothing downloads.
const checkMyData = vi.fn()
const startBrowserDownload = vi.fn()
vi.mock('@/lib/my-data-api', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/my-data-api')>()),
	checkMyData: () => checkMyData(),
}))
vi.mock('@/lib/operation-export-api', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/operation-export-api')>()),
	startBrowserDownload: (url: string) => startBrowserDownload(url),
}))

const { I18nextProvider } = await import('react-i18next')
const { MyDataRow } = await import('./my-data-section')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	checkMyData.mockReset()
	startBrowserDownload.mockReset()
})

function renderSection() {
	render(
		<I18nextProvider i18n={i18n}>
			<MyDataRow />
		</I18nextProvider>,
	)
	return screen.getByRole('button', { name: 'Télécharger' })
}

describe('MyDataRow', () => {
	it('downloads the zip once the check passes', async () => {
		checkMyData.mockResolvedValue(null)
		await userEvent.setup().click(renderSection())
		expect(startBrowserDownload).toHaveBeenCalledWith(expect.stringMatching(/\/api\/my-data$/))
	})

	it('says an export is already running, and downloads nothing', async () => {
		checkMyData.mockResolvedValue('TOO_MANY_EXPORTS')
		await userEvent.setup().click(renderSection())
		expect(await screen.findByText(/déjà en cours/)).toBeTruthy()
		expect(startBrowserDownload).not.toHaveBeenCalled()
	})
})
