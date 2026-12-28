import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { LayerImportApiError } from '@/lib/layer-import-api'

const { I18nextProvider } = await import('react-i18next')
const { ImportErrorPane } = await import('./import-errors')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const actions = { onClose: vi.fn(), onPickFile: vi.fn(), onEditAddress: vi.fn(), onRetry: vi.fn() }

function renderPane(error: LayerImportApiError) {
	render(
		<I18nextProvider i18n={i18n}>
			<ImportErrorPane
				error={error}
				fileName={null}
				address="http://ws.example/wfs"
				actions={actions}
			/>
		</I18nextProvider>,
	)
}

// An address that fails is never told off as an unreadable file.
describe('ImportErrorPane for an address', () => {
	it.each(['unreachable', 'unknown-layer', 'unsupported-output', 'empty-response'] as const)(
		'%s has its own message, with no word about a file or a GeoJSON export',
		(code) => {
			renderPane(new LayerImportApiError(code))
			const text = screen.getByTestId('import-error').textContent ?? ''
			expect(text).not.toMatch(/fichier|GeoJSON|illisible/i)
			expect(i18n.exists(`workspace.layersPanel.importWizard.errors.${code}.title`)).toBe(true)
			expect(i18n.exists(`workspace.layersPanel.importWizard.errors.${code}.hint`)).toBe(true)
		},
	)

	it('keeps the words of the server for an unknown layer', () => {
		renderPane(new LayerImportApiError('unknown-layer', "TYPENAME 'NOPE' doesn't exist"))
		expect(screen.getByText("TYPENAME 'NOPE' doesn't exist")).toBeTruthy()
	})

	it('asks for another layer when a source is too large', () => {
		renderPane(new LayerImportApiError('too-large'))
		expect(screen.getByTestId('import-error').textContent).toContain('une autre couche')
	})
})
