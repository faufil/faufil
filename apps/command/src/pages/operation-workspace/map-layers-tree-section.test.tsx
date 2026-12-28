import { createI18nInstance } from '@faufil/i18n'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { sampleTree } from '@/lib/layer-tree/fixtures'
import { renderWithRouter } from '@/test-router'

import { MapLayersTreeSectionView } from './map-layers-tree-section'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

describe('MapLayersTreeSectionView', () => {
	async function renderSection(overrides: Record<string, boolean> = {}) {
		const onToggle = vi.fn()
		await renderWithRouter(
			<I18nextProvider i18n={i18n}>
				<MapLayersTreeSectionView
					tree={sampleTree()}
					overrides={overrides}
					onToggle={onToggle}
					operationId="op-1"
				/>
			</I18nextProvider>,
			'/operations/op-1/equipes?lat=45.1&lon=5.7&zoom=12',
		)
		return { onToggle }
	}

	it('shows the same boxes as the tab, following the local choice', async () => {
		await renderSection({ B: false })
		const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement
		expect(box('Masquer « Comptage » sur ma carte').checked).toBe(true)
		expect(box('Afficher « Fonds » sur ma carte').checked).toBe(false)
	})

	it('puts a dash on a Calque whose content is partly unchecked', async () => {
		await renderSection({ A2: false })
		const box = screen.getByRole('checkbox', {
			name: 'Masquer « Comptage » sur ma carte',
		}) as HTMLInputElement
		expect(box.indeterminate).toBe(true)
	})

	it('toggles for this workstation with the row default', async () => {
		const { onToggle } = await renderSection()
		await userEvent.click(screen.getByRole('checkbox', { name: 'Masquer « Fonds » sur ma carte' }))
		expect(onToggle).toHaveBeenCalledWith('B', true)
	})

	it('links to the Calques tab, keeping the camera', async () => {
		await renderSection()
		const link = screen.getByRole('link', { name: "Ouvrir l'onglet" })
		expect(link.getAttribute('href')).toBe('/operations/op-1/calques?lat=45.1&lon=5.7&zoom=12')
	})
})
