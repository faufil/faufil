import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The POI picker behind « Envoyer vers un POI », queries and mutation stubbed. The
// filtering itself is in destination-picker-filter.test.ts; here, its wiring and the calls.
const POIS = [
	{ id: 'poi-1', name: 'Poste de Secours' },
	{ id: 'poi-2', name: 'Café du Port' },
]
const ASSETS = [{ id: 'asset-2', name: 'Équipe Chute' }]
const assignMutateAsync = vi.fn().mockResolvedValue(undefined)

vi.mock('@tanstack/react-query', () => ({
	useQuery: (query: { __name: string }) => ({ data: query.__name === 'poiList' ? POIS : ASSETS }),
	useMutation: () => ({ mutateAsync: assignMutateAsync }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

function procedure(name: string) {
	return {
		queryKey: () => [name],
		queryOptions: () => ({ __name: name }),
		mutationOptions: () => ({ __name: name }),
	}
}
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		poi: { list: procedure('poiList') },
		asset: { list: procedure('assetList') },
		poiType: { list: procedure('poiTypeList') },
		position: { listCurrent: procedure('positions') },
		poiAssignment: {
			assign: procedure('assign'),
			listForPoi: procedure('listForPoi'),
			listActive: procedure('listActive'),
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { AssignPoiToAssetDialog } = await import('./assign-poi-to-asset-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => assignMutateAsync.mockClear())

const OPERATION_ID = '11111111-1111-1111-1111-111111111111'

function renderDialog(assetIds: string[]) {
	const onAssigned = vi.fn()
	const onOpenChange = vi.fn()
	render(
		<I18nextProvider i18n={i18n}>
			<AssignPoiToAssetDialog
				assetIds={assetIds}
				operationId={OPERATION_ID}
				onOpenChange={onOpenChange}
				onAssigned={onAssigned}
			/>
		</I18nextProvider>,
	)
	return { onAssigned, onOpenChange }
}

describe('AssignPoiToAssetDialog', () => {
	it('filters the POIs and the Moyens by name, and says once when nothing matches', () => {
		renderDialog(['asset-1'])
		const search = screen.getByRole('searchbox', { name: 'Rechercher un POI ou un moyen' })

		fireEvent.change(search, { target: { value: 'chute' } })
		expect(screen.getByText('Équipe Chute')).toBeTruthy()
		expect(screen.queryByText('Poste de Secours')).toBeNull()

		fireEvent.change(search, { target: { value: 'zzz' } })
		expect(screen.getAllByText('Aucun résultat')).toHaveLength(1)
		expect(screen.queryByText('Rejoindre un autre moyen')).toBeNull()
	})

	it('assigns every selected Moyen to the picked POI once, then reports it', async () => {
		const { onAssigned, onOpenChange } = renderDialog(['asset-1', 'asset-2'])

		fireEvent.click(screen.getByText('Poste de Secours'))

		await waitFor(() => expect(onAssigned).toHaveBeenCalledTimes(1))
		expect(assignMutateAsync).toHaveBeenCalledTimes(2)
		expect(assignMutateAsync).toHaveBeenCalledWith({ poiId: 'poi-1', assetId: 'asset-1' })
		expect(assignMutateAsync).toHaveBeenCalledWith({ poiId: 'poi-1', assetId: 'asset-2' })
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})
})
