import type { AssetCopyPreview, AssetCopySource } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Reprendre des moyens »: choose a previous Operation, tick its Moyens, copy them.
const ORG = '00000000-0000-4000-8000-000000000001'
const RECENT = '00000000-0000-4000-8000-0000000000a1'
const OLDER = '00000000-0000-4000-8000-0000000000a2'
const TEAM = '00000000-0000-4000-8000-0000000000d1'

let sources: AssetCopySource[] = []
const previews: Record<string, AssetCopyPreview> = {}
const copy = vi.fn(async (_input: unknown) => ({ copied: 0 }))

function asset(id: string, name: string, teamId: string | null, alreadyPresent = false) {
	return {
		id,
		name,
		teamId,
		typeName: 'VSAV',
		typeIcon: 'Truck',
		typeProfile: 'vehicle',
		alreadyPresent,
	} as AssetCopyPreview['assets'][number]
}

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		assetCopy: {
			sources: {
				queryOptions: (input: { organizationId: string }) => ({
					queryKey: ['sources', input.organizationId],
					queryFn: async () => sources,
				}),
			},
			preview: {
				queryOptions: (input: { sourceOperationId: string }, o: { enabled: boolean }) => ({
					...o,
					queryKey: ['preview', input.sourceOperationId],
					queryFn: async () => previews[input.sourceOperationId],
				}),
			},
			copy: {
				mutationOptions: (o: object) => ({ ...o, mutationFn: (input: unknown) => copy(input) }),
			},
			pathKey: () => ['assetCopy'],
		},
		asset: { list: { queryKey: () => ['asset.list'] } },
		team: { list: { queryKey: () => ['team.list'] } },
		assetType: { list: { queryKey: () => ['assetType.list'] } },
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { ReuseAssetsDialog } = await import('./reuse-assets-dialog')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	copy.mockClear()
	sources = [
		{ id: RECENT, name: 'Trail des Crêtes', date: new Date('2026-11-02'), assetCount: 3 },
		{ id: OLDER, name: 'Fête du lac', date: new Date('2026-06-21'), assetCount: 1 },
	]
	previews[RECENT] = {
		teams: [{ id: TEAM, name: 'Équipe Nord' }],
		assets: [
			asset('00000000-0000-4000-8000-0000000000b1', 'VSAV 1', TEAM),
			asset('00000000-0000-4000-8000-0000000000b2', 'VSAV 2', TEAM),
			asset('00000000-0000-4000-8000-0000000000b3', 'Quad', null, true),
		],
	}
	previews[OLDER] = {
		teams: [],
		assets: [asset('00000000-0000-4000-8000-0000000000c1', 'Bateau', null)],
	}
})

function renderDialog() {
	const onClose = vi.fn()
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<ReuseAssetsDialog
					operationId="op-1"
					organizations={[{ id: ORG, name: 'Secours du Val' }]}
					onClose={onClose}
				/>
			</I18nextProvider>
		</QueryClientProvider>,
	)
	return onClose
}

const checkbox = (name: string) => screen.getByRole('checkbox', { name: new RegExp(name) })

describe('ReuseAssetsDialog', () => {
	it('opens on the most recent Operation, Moyens ticked except those already present', async () => {
		renderDialog()

		expect(await screen.findByText('VSAV 1')).toBeTruthy()
		expect((screen.getByLabelText('Opération') as HTMLSelectElement).value).toBe(RECENT)
		expect((checkbox('VSAV 1') as HTMLInputElement).checked).toBe(true)
		expect((checkbox('Quad') as HTMLInputElement).checked).toBe(false)
		expect(screen.getByText('Déjà présent')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Reprendre 2 moyens' })).toBeTruthy()
	})

	it('copies only the ticked Moyens, then closes', async () => {
		const onClose = renderDialog()
		fireEvent.click(await screen.findByRole('checkbox', { name: /VSAV 2/ }))
		fireEvent.click(screen.getByRole('button', { name: 'Reprendre 1 moyen' }))

		await waitFor(() => expect(onClose).toHaveBeenCalled())
		expect(copy).toHaveBeenCalledWith({
			operationId: 'op-1',
			organizationId: ORG,
			sourceOperationId: RECENT,
			assetIds: ['00000000-0000-4000-8000-0000000000b1'],
		})
	})

	it('a Team box ticks and unticks all its Moyens', async () => {
		renderDialog()
		const team = await screen.findByRole('checkbox', { name: /Équipe Nord/ })
		fireEvent.click(team)

		expect((checkbox('VSAV 1') as HTMLInputElement).checked).toBe(false)
		expect((checkbox('VSAV 2') as HTMLInputElement).checked).toBe(false)
		expect(screen.getByRole('button', { name: 'Reprendre 0 moyen' })).toHaveProperty(
			'disabled',
			true,
		)
	})

	it('choosing another Operation shows its Moyens and copies from it', async () => {
		renderDialog()
		await screen.findByText('VSAV 1')
		fireEvent.change(screen.getByLabelText('Opération'), { target: { value: OLDER } })

		expect(await screen.findByText('Bateau')).toBeTruthy()
		expect(screen.queryByText('VSAV 1')).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Reprendre 1 moyen' }))
		await waitFor(() =>
			expect(copy).toHaveBeenCalledWith({
				operationId: 'op-1',
				organizationId: ORG,
				sourceOperationId: OLDER,
				assetIds: ['00000000-0000-4000-8000-0000000000c1'],
			}),
		)
	})

	it('says so when there is no previous Operation, and offers nothing to copy', async () => {
		sources = []
		renderDialog()

		expect(await screen.findByText('Aucune opération précédente')).toBeTruthy()
		expect(screen.queryByLabelText('Opération')).toBeNull()
		expect(screen.getByRole('button', { name: 'Reprendre 0 moyen' })).toHaveProperty(
			'disabled',
			true,
		)
	})
})
