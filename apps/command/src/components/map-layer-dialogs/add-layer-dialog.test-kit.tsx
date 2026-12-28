// Shared setup of the « Ajouter un calque » window tests.
import { createI18nInstance } from '@faufil/i18n'
import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { type Mock, beforeAll, vi } from 'vitest'

import { type SearchOptions, searchSnapshot } from '@/lib/layer-catalog/search'

import { AddMapLayerWindow, type AddMapLayerWindowProps } from './add-layer-dialog'
import { FULL_CATALOG, type SetupOptions, catalogClient } from './catalog-search.test-kit'
export { findAddButton, searchFor } from './catalog-search.test-kit'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

export const LYON = { west: 4.7, south: 45.6, east: 5.0, north: 45.9 }
export const TILES = ['raster-tiles'] as const
export const VECTOR = ['vector-source'] as const

export function search(query: string, options: Omit<SearchOptions, 'locale'>) {
	return searchSnapshot(FULL_CATALOG, query, { locale: 'fr', ...options })
}

// An Admin by default: tiles, custom address and sources the server reads.
export function setup({ catalog, ...overrides }: SetupOptions = {}): {
	create: Mock
	onImportSource: Mock
	unmount: () => void
} {
	const create = vi.fn().mockResolvedValue(undefined)
	const onImportSource = vi.fn()
	const props: AddMapLayerWindowProps = {
		open: true,
		onOpenChange: vi.fn(),
		existingUrlTemplates: new Set(),
		create,
		allowCustom: true,
		onImportSource,
		...overrides,
	}
	const view = render(
		<QueryClientProvider client={catalogClient(catalog)}>
			<I18nextProvider i18n={i18n}>
				<AddMapLayerWindow {...props} />
			</I18nextProvider>
		</QueryClientProvider>,
	)
	return { create, onImportSource, unmount: view.unmount }
}
