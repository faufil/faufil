import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { AssetRow, AssetTypeRow, TeamRow } from './dialogs'

vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))
vi.mock('@/hooks/use-invalidate-on-success', () => ({ useInvalidateOnSuccess: () => vi.fn() }))
vi.mock('./dialogs', () => ({
	CreateAssetDialog: () => null,
	CreateTeamDialog: () => null,
	DeleteAssetDialog: () => null,
	EditAssetDialog: () => null,
	EditTeamDialog: () => null,
}))
vi.mock('./dialogs/add-assets-menu', () => ({ AddAssetsMenu: () => null }))
vi.mock('./dialogs/delete-team-dialog', () => ({ DeleteTeamDialog: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { MoyensEquipesSection } = await import('./parametres-moyens-equipes-section')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const teams = [
	{ id: 't-nord', name: 'Nord' },
	{ id: 't-sud', name: 'Sud' },
] as TeamRow[]
const assetTypes = [
	{ id: 'ty-boat', name: 'Bateau', icon: 'Ship' },
	{ id: 'ty-foot', name: 'À pied', icon: 'Footprints' },
] as AssetTypeRow[]
const assets = [
	{ id: 'a1', name: 'Patrouille 1', teamId: 't-nord', assetTypeId: 'ty-foot', statusId: 's' },
	{ id: 'a2', name: 'Zodiac', teamId: 't-sud', assetTypeId: 'ty-boat', statusId: 's' },
] as AssetRow[]
const crew = [{ assetId: 'a1', userName: 'Gaël Morvan' }]

function renderSection() {
	render(
		<I18nextProvider i18n={i18n}>
			<MoyensEquipesSection
				operationId="op"
				organizationId="org"
				teams={teams}
				assets={assets}
				assetsLoading={false}
				statuses={[]}
				assetTypes={assetTypes}
				crew={crew}
				editable
			/>
		</I18nextProvider>,
	)
}

const search = () => screen.getByRole('textbox', { name: 'Rechercher un moyen' })

describe('MoyensEquipesSection search', () => {
	it('finds « gael » in the crew and hides the Équipe with nothing found', () => {
		renderSection()
		fireEvent.change(search(), { target: { value: 'gael' } })
		expect(screen.getByText('Patrouille 1')).toBeDefined()
		expect(screen.queryByRole('region', { name: 'Sud' })).toBeNull()
	})

	it('finds a Moyen by its Type', () => {
		renderSection()
		fireEvent.change(search(), { target: { value: 'bateau' } })
		expect(screen.getByText('Zodiac')).toBeDefined()
		expect(screen.queryByText('Patrouille 1')).toBeNull()
	})

	it('says nothing was found and clears the search', () => {
		renderSection()
		fireEvent.change(search(), { target: { value: 'vsav' } })
		expect(screen.getByText('Aucun moyen pour « vsav »')).toBeDefined()
		fireEvent.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
		expect(screen.getByText('Patrouille 1')).toBeDefined()
		expect(screen.getByText('Zodiac')).toBeDefined()
	})

	it('keeps an empty Équipe while not searching', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<MoyensEquipesSection
					operationId="op"
					organizationId="org"
					teams={[...teams, { id: 't-est', name: 'Est' } as TeamRow]}
					assets={assets}
					assetsLoading={false}
					statuses={[]}
					assetTypes={assetTypes}
					crew={crew}
					editable
				/>
			</I18nextProvider>,
		)
		expect(screen.getByRole('region', { name: 'Est' })).toBeDefined()
	})
})
