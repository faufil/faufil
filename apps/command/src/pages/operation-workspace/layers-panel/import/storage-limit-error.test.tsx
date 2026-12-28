import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { LayerImportApiError, summarizeFile } from '@/lib/layer-import-api'

const { I18nextProvider } = await import('react-i18next')
const { ImportErrorPane } = await import('./import-errors')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	vi.unstubAllGlobals()
})

const MB = 1024 * 1024

// Maquette 04-limite, « import refusé ».
describe('an import refused for lack of space', () => {
	it('says what the layer takes and what is left, with Annuler and another file', () => {
		const actions = {
			onClose: vi.fn(),
			onPickFile: vi.fn(),
			onEditAddress: vi.fn(),
			onRetry: vi.fn(),
		}
		const error = new LayerImportApiError('storage-limit', '', undefined, undefined, {
			requestedBytes: 12 * MB,
			remainingBytes: 6.9 * MB,
		})
		render(
			<I18nextProvider i18n={i18n}>
				<ImportErrorPane
					error={error}
					fileName="Parcelles.geojson"
					address={null}
					actions={actions}
				/>
			</I18nextProvider>,
		)
		expect(screen.getByText('Parcelles.geojson')).toBeTruthy()
		expect(screen.getByText('Ce calque prend 12 Mo. Il reste 6,9 Mo.')).toBeTruthy()

		fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
		expect(actions.onClose).toHaveBeenCalled()
		fireEvent.click(screen.getByRole('button', { name: 'Choisir un autre fichier' }))
		expect(actions.onPickFile).toHaveBeenCalled()
	})

	it('reads the code from a 413 answer rather than calling it too large', async () => {
		const body = { error: 'storage-limit', remainingBytes: 10, requestedBytes: 20 }
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify(body), { status: 413 })),
		)
		const error = await summarizeFile('op', new File(['{}'], 'a.geojson')).catch((e: unknown) => e)
		expect(error).toMatchObject({
			code: 'storage-limit',
			storage: { remainingBytes: 10, requestedBytes: 20 },
		})
	})
})
