import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { LYON, VECTOR, findAddButton, search, searchFor, setup } from './add-layer-dialog.test-kit'

// What each user may add, and the hand-over to the import wizard.
describe('catalog pane, sources the server reads and roles', () => {
	it('hands a source the server reads over to the import wizard', async () => {
		const user = userEvent.setup()
		const { create, onImportSource } = setup({ catalog: 'short' })
		const wfs = search('BD TOPO communes', { kinds: VECTOR }).find(
			(item) => item.kind === 'vector-source' && item.draft.source.format === 'wfs',
		)
		if (!wfs) throw new Error('no WFS entry')

		await searchFor(user, 'BD TOPO communes')
		await user.click(await findAddButton(wfs.draft.name))

		expect(create).not.toHaveBeenCalled()
		expect(onImportSource).toHaveBeenCalledWith({
			source: {
				format: 'wfs',
				url: expect.stringContaining('data.geopf.fr/wfs'),
				typeName: 'BDTOPO_V3:commune',
			},
			name: wfs.draft.name,
			parentLayerId: null,
		})
	})

	it('builds an Overpass query over the Périmètre, and offers none without one', async () => {
		const user = userEvent.setup()
		const overpass = search('defibrillator', { kinds: VECTOR }).find(
			(item) => item.kind === 'vector-source' && item.draft.source.format === 'overpass',
		)
		if (!overpass) throw new Error('no Overpass entry')
		const { onImportSource, unmount } = setup({ catalog: 'short', perimeter: LYON })

		await searchFor(user, 'defibrillator')
		await user.click(await findAddButton(overpass.draft.name))
		expect(onImportSource.mock.calls[0]?.[0].source).toMatchObject({
			format: 'overpass',
			url: 'https://overpass-api.de/api/interpreter',
			query: expect.stringContaining('nwr["emergency"="defibrillator"](45.600000,4.700000'),
		})
		unmount()

		setup({ catalog: 'short', perimeter: null })
		await searchFor(user, 'defibrillator')
		const button = await findAddButton(overpass.draft.name)
		expect((button as HTMLButtonElement).disabled).toBe(true)
	})

	it('shows an Éditeur the sources the server reads, without tiles nor custom address', async () => {
		setup({ create: undefined, allowCustom: false })
		const cards = await screen.findAllByTestId('catalog-card')
		for (const card of cards) expect(card.textContent).not.toContain('Tuiles')
		expect(screen.queryByRole('button', { name: 'Adresse de tuiles personnalisée' })).toBeNull()
	})

	it('shows the Organization tier tiles only', async () => {
		setup({ onImportSource: undefined })
		const cards = await screen.findAllByTestId('catalog-card')
		for (const card of cards) expect(card.textContent).toContain('Tuiles')
	})
})
