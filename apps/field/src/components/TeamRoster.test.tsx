import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { AssetRow } from './AssetRow'
import { TeamRoster } from './TeamRoster'
import { Text } from './Text'

let mockRosterRows: unknown[] = []

// TeamRoster's live updates now come from `useFieldRealtimeEvent`
// registering against `FieldRealtimeProvider`'s context, not a direct
// `useSubscription` call — rendered here with no surrounding Provider, so the
// hook silently no-ops (its own comment) and there's nothing left to mock out.
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		assignment: {
			listMyOrganizationRoster: {
				queryOptions: () => ({
					queryKey: ['roster'],
					queryFn: () => Promise.resolve(mockRosterRows),
					initialData: mockRosterRows,
				}),
			},
		},
	}),
}))

jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { id: 'user-me' } },
		source: 'live',
		isPending: false,
	}),
}))

function rosterRow(overrides: Partial<Record<string, unknown>> = {}) {
	return {
		id: 'assignment-1',
		operationId: 'op-1',
		userId: 'user-other',
		assetId: 'asset-1',
		startedAt: new Date().toISOString(),
		endedAt: null,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		userName: 'Alex',
		userEmail: 'alex@example.test',
		assetName: 'Ambulance 1',
		assetTypeName: 'Ambulance',
		assetTypeIcon: 'Ambulance',
		teamName: 'Alpha',
		statusLabel: 'Disponible',
		statusColor: '#22c55e',
		// A position by default: the row is a button.
		hasPosition: true,
		...overrides,
	}
}

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function renderRoster(
	onLocateAsset: (...args: unknown[]) => void = jest.fn(),
	instance = i18n,
) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n: instance },
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(TeamRoster, { operationId: 'op-1', onLocateAsset }),
				),
			),
		)
	})
	return renderer
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => flatten(node))
}

function flatten(node: TestRenderer.ReactTestInstance | string): string {
	if (typeof node === 'string') return node
	return node.children.map(flatten).join('')
}

async function unmount(renderer: TestRenderer.ReactTestRenderer) {
	await act(() => {
		renderer.unmount()
	})
}

describe('TeamRoster', () => {
	it('titles the section « Sur le terrain »', async () => {
		mockRosterRows = [rosterRow()]
		const renderer = await renderRoster()
		expect(texts(renderer)).toContain('Sur le terrain')
		await unmount(renderer)
	})

	it("leaves out the caller's own Moyen", async () => {
		mockRosterRows = [
			rosterRow({ userId: 'user-me', assetId: 'asset-mine', assetName: 'Binôme Laval' }),
			rosterRow({ userId: 'user-other', assetId: 'asset-2', assetName: 'Patrouille Romeyer' }),
		]
		const renderer = await renderRoster()
		const names = renderer.root.findAllByType(AssetRow).map((row) => row.props.name)
		expect(names).toEqual(['Patrouille Romeyer'])
		await unmount(renderer)
	})

	it('says « Personne d’autre sur le terrain. » when the caller is alone', async () => {
		mockRosterRows = [rosterRow({ userId: 'user-me' })]
		const renderer = await renderRoster()
		expect(renderer.root.findAllByType(AssetRow)).toHaveLength(0)
		expect(texts(renderer)).toContain('Personne d’autre sur le terrain.')
		await unmount(renderer)
	})

	it('orders « Votre équipe », the other Teams under their own name, then « Sans équipe »', async () => {
		mockRosterRows = [
			rosterRow({ userId: 'u3', assetId: 'a-solo', teamName: null }),
			rosterRow({ userId: 'u2', assetId: 'a-veh', teamName: 'Équipe 1' }),
			rosterRow({ userId: 'user-me', assetId: 'a-mine', teamName: 'Patrouilles' }),
			rosterRow({ userId: 'u4', assetId: 'a-pat', teamName: 'Patrouilles' }),
		]
		const renderer = await renderRoster()
		const headers = texts(renderer).filter((text) =>
			['Votre équipe', 'Équipe 1', 'Équipe Équipe 1', 'Sans équipe', 'Patrouilles'].includes(text),
		)
		expect(headers).toEqual(['Votre équipe', 'Équipe 1', 'Sans équipe'])
		await unmount(renderer)
	})

	it('keeps a Moyen without a Team under « Sans équipe »', async () => {
		mockRosterRows = [rosterRow({ teamName: null, assetName: 'VTT 2' })]
		const renderer = await renderRoster()
		expect(texts(renderer)).toContain('Sans équipe')
		expect(renderer.root.findByType(AssetRow).props.name).toBe('VTT 2')
		await unmount(renderer)
	})

	it('does not repeat the name of a Moyen named after its only crew member', async () => {
		mockRosterRows = [rosterRow({ userName: 'André', assetName: 'André' })]
		const renderer = await renderRoster()
		expect(renderer.root.findByType(AssetRow).props.crewLine).toBe('')
		expect(texts(renderer)).toContain('Disponible')
		await unmount(renderer)
	})

	it('names the crew after the status otherwise', async () => {
		mockRosterRows = [
			rosterRow({ userId: 'u1', userName: 'Hugo Vial', assetName: 'Patrouille Romeyer' }),
			rosterRow({ userId: 'u2', userName: 'Lina Roche', assetName: 'Patrouille Romeyer' }),
		]
		const renderer = await renderRoster()
		expect(texts(renderer)).toContain('Disponible · Hugo Vial, Lina Roche')
		await unmount(renderer)
	})

	it('reads « Sans position » for a Moyen without a position, and makes it no button', async () => {
		mockRosterRows = [rosterRow({ hasPosition: false })]
		const renderer = await renderRoster()
		expect(renderer.root.findByType(AssetRow).props.onShowOnMap).toBeNull()
		expect(texts(renderer)).toContain('Sans position')
		await unmount(renderer)
	})

	it("draws each row with its Type's icon", async () => {
		mockRosterRows = [rosterRow({ assetTypeIcon: 'Bike' })]
		const renderer = await renderRoster()
		expect(renderer.root.findByType(AssetRow).props.icon).toBe('Bike')
		await unmount(renderer)
	})

	// A not-customized status (null label) translates via its `code`.
	it("translates a not-customized status into the app's current language", async () => {
		mockRosterRows = [rosterRow({ statusLabel: null, statusCode: 'active' })]
		const en = createI18nInstance('en')
		if (!en.isInitialized) {
			await new Promise<void>((resolve) => en.on('initialized', () => resolve()))
		}
		const renderer = await renderRoster(jest.fn(), en)
		expect(JSON.stringify(renderer.toJSON())).toContain('Active')
		expect(JSON.stringify(renderer.toJSON())).not.toContain('Actif')
		await unmount(renderer)
	})

	it('falls back to the raw label for a custom status (no code)', async () => {
		mockRosterRows = [rosterRow({ statusLabel: 'Sur zone', statusCode: null })]
		const renderer = await renderRoster()
		expect(JSON.stringify(renderer.toJSON())).toContain('Sur zone')
		await unmount(renderer)
	})

	// The crew comes from the same grouping pass as the crew line.
	it("shows the Moyen on the Map with its id, name and every crew member's userId", async () => {
		mockRosterRows = [
			rosterRow({ userId: 'user-a', userName: 'Alex', assetId: 'asset-1' }),
			rosterRow({ userId: 'user-b', userName: 'Sam', assetId: 'asset-1' }),
		]
		const onLocateAsset = jest.fn()
		const renderer = await renderRoster(onLocateAsset)
		const button = renderer.root.findByProps({ accessibilityHint: 'Voir sur la carte' })
		await act(() => {
			button.props.onPress()
		})
		expect(onLocateAsset).toHaveBeenCalledWith('asset-1', 'Ambulance 1', ['user-a', 'user-b'])
		await unmount(renderer)
	})
})
