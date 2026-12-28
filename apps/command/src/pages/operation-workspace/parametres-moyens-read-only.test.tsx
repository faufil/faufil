import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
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

function renderSection(editable: boolean) {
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
				editable={editable}
			/>
		</I18nextProvider>,
	)
}

const menus = () => screen.queryAllByRole('button', { name: /Actions|Modifier/ })

// A Membre, or anyone on a closed Operation: the list to read, no row menu.
describe('MoyensEquipesSection read-only', () => {
	it('lists the Moyens with no menu to change them', () => {
		renderSection(false)
		expect(screen.getByText('Zodiac')).toBeTruthy()
		expect(menus()).toHaveLength(0)
	})

	it('has a menu on each Équipe and Moyen when it can be changed', () => {
		renderSection(true)
		expect(menus().length).toBeGreaterThan(0)
	})
})
