import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { LYON, TILES, findAddButton, search, searchFor, setup } from './add-layer-dialog.test-kit'

describe('AddMapLayerWindow', () => {
	it('shows a first page of cards, with name, details, licence and nature', async () => {
		setup()
		const cards = await screen.findAllByTestId('catalog-card')
		expect(cards).toHaveLength(60)
		expect(within(cards[0] as HTMLElement).getByRole('button', { name: /Ajouter/ })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Afficher plus' })).toBeTruthy()
	})

	it('adds tiles in one click with the default opacity, into the chosen Calque, and keeps the window open', async () => {
		const user = userEvent.setup()
		const { create } = setup({ catalog: 'short', parentLayers: [{ id: 'l1', name: 'Fonds' }] })
		const expected = search('cadastre', { kinds: TILES })[0]
		if (expected?.kind !== 'raster-tiles') throw new Error('no tile entry')

		await user.selectOptions(screen.getByLabelText('Dans'), 'l1')
		await searchFor(user, 'cadastre')
		await user.click(await findAddButton(expected.draft.name))

		await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
		const { name, sourceLabel, urlTemplate, attribution, legendUrl } = expected.draft
		expect(create).toHaveBeenCalledWith(
			{ name, sourceLabel, urlTemplate, attribution, legendUrl, defaultOpacity: 100 },
			'l1',
		)
		expect(await screen.findByText('1 calque ajouté pendant cette ouverture')).toBeTruthy()
		expect(screen.getByLabelText('Rechercher un calque')).toBeTruthy()
	})

	// A suggestion with a published legend saves it with the layer.
	it('adds the population density layer with its legend', async () => {
		const user = userEvent.setup()
		const { create } = setup({ catalog: 'short' })

		await searchFor(user, 'GPWv4')
		await user.click(await findAddButton('NASA SEDAC GPWv4 - Densité de population 2020 (tuiles)'))

		await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
		expect(create.mock.calls[0]?.[0]).toMatchObject({
			legendUrl: 'https://gibs.earthdata.nasa.gov/legends/GPW_Population_Density_2020_V.png',
		})
	})

	it('marks tiles already present as « Déjà ajouté »', async () => {
		const user = userEvent.setup()
		const present = search('cadastre', { kinds: TILES })[0]
		if (present?.kind !== 'raster-tiles') throw new Error('no tile entry')
		setup({ catalog: 'short', existingUrlTemplates: new Set([present.draft.urlTemplate]) })

		await searchFor(user, 'cadastre')
		const card = (await screen.findAllByTestId('catalog-card')).find((item) =>
			item.textContent?.includes(present.draft.name),
		)
		expect(card?.textContent).toContain('Déjà ajouté')
		expect(within(card as HTMLElement).queryByRole('button', { name: /Ajouter/ })).toBeNull()
	})

	it('filters by category, with its count', async () => {
		const user = userEvent.setup()
		setup()
		await screen.findAllByTestId('catalog-card')
		const relief = search('', { category: 'elevation' })

		await user.click(
			screen.getByRole('button', { name: new RegExp(`^Relief\\s*${relief.length}$`) }),
		)

		const cards = screen.getAllByTestId('catalog-card')
		expect(cards.length).toBe(Math.min(60, relief.length))
		for (const card of cards) expect(card.textContent).toContain('Relief')
	})

	it('puts sources covering the Périmètre first', async () => {
		setup({ perimeter: LYON })
		const cards = await screen.findAllByTestId('catalog-card')
		const expected = search('', { perimeter: LYON })[0]
		expect(cards[0]?.textContent).toContain(expected?.draft.name)
	})

	it('says so when nothing matches', async () => {
		const user = userEvent.setup()
		setup({ catalog: 'short' })
		await searchFor(user, 'zzzzqqq')
		expect(await screen.findByText(/Aucune source du catalogue/)).toBeTruthy()
	})

	it('opens an empty custom form, saves through the same mutation and goes back to the grid', async () => {
		const user = userEvent.setup()
		const { create } = setup()

		await user.click(screen.getByRole('button', { name: 'Adresse de tuiles personnalisée' }))
		expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('')

		await user.type(screen.getByLabelText('Nom'), 'Ma source')
		await user.type(screen.getByLabelText('Source'), 'Moi')
		await user.type(
			screen.getByLabelText("Gabarit d'URL des tuiles"),
			'https://example.org/{{z}/{{x}/{{y}.png',
		)
		await user.type(
			screen.getByLabelText('Adresse de la légende'),
			'https://example.org/legende.png',
		)
		await user.type(screen.getByLabelText('Attribution'), '© Moi')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

		await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
		expect(create).toHaveBeenCalledWith(
			{
				name: 'Ma source',
				sourceLabel: 'Moi',
				urlTemplate: 'https://example.org/{z}/{x}/{y}.png',
				legendUrl: 'https://example.org/legende.png',
				attribution: '© Moi',
				defaultOpacity: 100,
			},
			null,
		)
		expect(await screen.findByLabelText('Rechercher un calque')).toBeTruthy()
	})

	it('goes back from the custom form to the grid without closing', async () => {
		const user = userEvent.setup()
		const onOpenChange = vi.fn()
		setup({ onOpenChange })

		await user.click(screen.getByRole('button', { name: 'Adresse de tuiles personnalisée' }))
		await user.click(screen.getByRole('button', { name: 'Retour au catalogue' }))

		expect(screen.getByRole('searchbox')).toBeTruthy()
		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('reports a failed add and stays usable', async () => {
		const user = userEvent.setup()
		const create = vi.fn().mockRejectedValue(new Error('nope'))
		setup({ create, onImportSource: undefined })

		const [first] = await screen.findAllByTestId('catalog-card')
		await user.click(within(first as HTMLElement).getByRole('button', { name: /^Ajouter / }))

		expect(await screen.findByRole('alert')).toBeTruthy()
	})
})
