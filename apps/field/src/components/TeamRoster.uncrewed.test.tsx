import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { AssetDetailCrew } from './AssetDetailCrew'
import { AssetRow } from './AssetRow'
import { TeamRoster } from './TeamRoster'
import { Text } from './Text'

let mockUncrewed: () => Promise<unknown[]> = () => Promise.resolve([])

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		assignment: {
			listMyOrganizationRoster: {
				queryOptions: () => ({ queryKey: ['roster'], queryFn: () => Promise.resolve([]) }),
			},
			listMyOrganizationUncrewedAssets: {
				queryOptions: () => ({ queryKey: ['uncrewed'], queryFn: () => mockUncrewed() }),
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

const motopompe = {
	assetId: 'asset-free',
	assetName: 'Motopompe',
	assetTypeName: 'Remorque',
	assetTypeIcon: 'Truck',
	teamName: 'Véhicules',
	statusLabel: null,
	statusColor: '#22c55e',
	statusCode: 'available',
	hasPosition: false,
}

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(element: React.ReactElement) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(QueryClientProvider, { client: queryClient }, element),
			),
		)
	})
	// Both lists resolve on their own tick.
	await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
	return renderer
}

const texts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findAllByType(Text).map((node) => flatten(node))

function flatten(node: TestRenderer.ReactTestInstance | string): string {
	if (typeof node === 'string') return node
	return node.children.map(flatten).join('')
}

const roster = () => createElement(TeamRoster, { operationId: 'op-1', onLocateAsset: jest.fn() })

describe('TeamRoster, a Moyen nobody is on', () => {
	it('reads « Sans utilisateur » in place of the crew, and « Sans position »', async () => {
		mockUncrewed = () => Promise.resolve([motopompe])
		const renderer = await render(roster())
		const [row] = renderer.root.findAllByType(AssetRow)
		expect(row?.props).toMatchObject({ name: 'Motopompe', noUserLabel: 'Sans utilisateur' })
		expect(texts(renderer)).toEqual(expect.arrayContaining(['Véhicules', 'Sans utilisateur']))
		const spoken = renderer.root.findAll((node) =>
			String(node.props.accessibilityLabel ?? '').startsWith('Motopompe'),
		)[0]?.props.accessibilityLabel
		expect(spoken).toBe('Motopompe, Disponible, Sans utilisateur, Sans position')
		act(() => renderer.unmount())
	})

	it('shows the list as before on a server without this list', async () => {
		mockUncrewed = () =>
			Promise.reject(Object.assign(new Error('No procedure'), { data: { code: 'NOT_FOUND' } }))
		const renderer = await render(roster())
		expect(renderer.root.findAllByType(AssetRow)).toHaveLength(0)
		expect(texts(renderer)).toContain('Personne d’autre sur le terrain.')
		act(() => renderer.unmount())
	})
})

describe('AssetDetailCrew', () => {
	it('says « Sans utilisateur » for an empty crew', async () => {
		const renderer = await render(createElement(AssetDetailCrew, { crew: [] }))
		expect(texts(renderer)).toEqual(['Sans utilisateur'])
		act(() => renderer.unmount())
	})

	it('lists the crew otherwise', async () => {
		const crew = [{ userName: 'Nina Sabatier', userImage: null }]
		const renderer = await render(createElement(AssetDetailCrew, { crew }))
		expect(texts(renderer)).toContain('Nina Sabatier')
		act(() => renderer.unmount())
	})
})
