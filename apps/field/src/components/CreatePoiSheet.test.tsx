import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AlertTriangle, Cross } from 'lucide-react-native'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Switch, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { resolveIconColor } from '../lib/contrast-color'
import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import { CreatePoiSheet } from './CreatePoiSheet'
import { MapSheet } from './MapSheet'
import { Text, TextInput } from './Text'

const mockUpdatePoiFn = jest.fn(() => Promise.resolve({}))

// Same hoisting constraint as this app's other trpc mocks — only
// `mock`-prefixed outer bindings are reachable from inside jest.mock().
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		poi: {
			list: { queryKey: (input: unknown) => ['pois', input] },
			// Forwards the real `onSuccess` (unlike a bare `() => ({...})` mock)
			// so the save-then-close behavior can actually be exercised.
			update: { mutationOptions: (opts: object) => ({ mutationFn: mockUpdatePoiFn, ...opts }) },
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const POI_TYPES = [
	{
		id: 'type-1',
		operationId: 'op-1',
		name: 'Poste de secours',
		icon: 'Cross' as const,
		color: '#dc2626',
		dangerous: false,
		position: 0,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
	},
	{
		id: 'type-2',
		operationId: 'op-1',
		name: 'Zone dangereuse',
		icon: 'AlertTriangle' as const,
		color: '#f59e0b',
		dangerous: true,
		position: 1,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
	},
]

const POI = {
	id: 'poi-1',
	operationId: 'op-1',
	name: 'Nouveau POI',
	poiTypeId: 'type-1',
	lat: 45.75,
	lon: 4.85,
	address: null,
	dangerous: false,
	createdByUserId: 'user-1',
	temporary: false,
	importBatchId: null,
	archivedAt: null,
	createdAt: new Date().toISOString(),
	updatedAt: new Date().toISOString(),
}

function tree(queryClient: QueryClient, poi: typeof POI | null, onClose: () => void) {
	return createElement(
		I18nextProvider,
		{ i18n },
		createElement(
			QueryClientProvider,
			{ client: queryClient },
			createElement(CreatePoiSheet, { poi, operationId: 'op-1', poiTypes: POI_TYPES, onClose }),
		),
	)
}

async function renderSheet(poi: typeof POI | null, onClose: () => void = jest.fn()) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(tree(queryClient, poi, onClose))
	})
	mounted.push(renderer) // unmounted after each test, or the title's focus timer leaks
	return { renderer, queryClient }
}
const mounted: TestRenderer.ReactTestRenderer[] = []

// Re-renders the *same* instance with new props — unlike `renderSheet`, which
// mounts a fresh one — so a `poi` prop change (a new object reference, or
// null) exercises the component's own local state rather than starting over.
async function updateSheet(
	renderer: TestRenderer.ReactTestRenderer,
	queryClient: QueryClient,
	poi: typeof POI | null,
	onClose: () => void = jest.fn(),
) {
	await act(() => {
		renderer.update(tree(queryClient, poi, onClose))
	})
}

afterEach(async () => {
	await act(() => {
		for (const renderer of mounted.splice(0)) renderer.unmount()
	})
	mockUpdatePoiFn.mockClear()
	__resetLiaisonForTests()
})

function findButtonByLabel(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const button = renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.findAllByType(Text).some((t) => t.props.children === label))
	if (!button) throw new Error(`No TouchableOpacity found containing Text "${label}"`)
	return button
}

// The type is changed through « Changer de type » and the list, as on creation.
async function pickType(renderer: TestRenderer.ReactTestRenderer, label: string) {
	await act(() => findButtonByLabel(renderer, 'Changer de type').props.onPress())
	await act(() => findButtonByLabel(renderer, label).props.onPress())
}

describe('CreatePoiSheet', () => {
	it('seeds the form from the given POI (name, type, dangerous)', async () => {
		const { renderer } = await renderSheet(POI)

		expect(renderer.root.findByType(TextInput).props.value).toBe('Nouveau POI')
		expect(renderer.root.findByType(Switch).props.value).toBe(false)
	})

	it('goes back from « Changer de type » to the form without closing it', async () => {
		const { renderer } = await renderSheet(POI)
		await act(() => renderer.root.findByType(TextInput).props.onChangeText('Citerne nord'))
		await act(() => findButtonByLabel(renderer, 'Changer de type').props.onPress())
		await act(() => renderer.root.findAllByProps({ testID: 'add-poi-back' })[0]?.props.onPress())
		expect(renderer.root.findByType(TextInput).props.value).toBe('Citerne nord')
	})

	it('re-seeds the dangerous switch from the selected POI Type default', async () => {
		const { renderer } = await renderSheet(POI)
		// Starts from the POI's own stored value (type-1, not dangerous).
		expect(renderer.root.findByType(Switch).props.value).toBe(false)

		// Picking the dangerous Type flips the switch on…
		await pickType(renderer, 'Zone dangereuse')
		expect(renderer.root.findByType(Switch).props.value).toBe(true)

		// …and picking a non-dangerous Type flips it back off.
		await pickType(renderer, 'Poste de secours')
		expect(renderer.root.findByType(Switch).props.value).toBe(false)
	})

	it('saves the edited name/type/dangerous via poi.update, then closes', async () => {
		const onClose = jest.fn()
		const { renderer } = await renderSheet(POI, onClose)

		await act(() => {
			renderer.root.findByType(TextInput).props.onChangeText('Point signalé')
		})
		await pickType(renderer, 'Zone dangereuse')
		await act(() => {
			renderer.root.findByType(Switch).props.onValueChange(true)
		})
		await act(async () => {
			findButtonByLabel(renderer, 'Enregistrer').props.onPress()
			await Promise.resolve()
		})

		expect(mockUpdatePoiFn).toHaveBeenCalledWith(
			{ id: 'poi-1', name: 'Point signalé', poiTypeId: 'type-2', dangerous: true },
			expect.anything(),
		)
		expect(onClose).toHaveBeenCalled()
	})

	it('disables saving when the name is blank', async () => {
		const { renderer } = await renderSheet(POI)

		await act(() => {
			renderer.root.findByType(TextInput).props.onChangeText('   ')
		})

		expect(findButtonByLabel(renderer, 'Enregistrer').props.disabled).toBe(true)
	})

	it('is not visible (renders nothing meaningful) when poi is null', async () => {
		const { renderer } = await renderSheet(null)

		expect(() => renderer.root.findByType(TextInput)).toThrow()
	})

	// A type's icon used to hardcode white, which disappears on a light POI Type
	// colour. `#f59e0b` (the fixture's "Zone dangereuse" amber) is light enough that white
	// is the wrong answer there.
	it('draws the type icon in a colour readable on the type, never a hardcoded white', async () => {
		const { renderer } = await renderSheet(POI)

		expect(renderer.root.findByType(Cross).props.color).toBe(resolveIconColor('#dc2626'))

		await pickType(renderer, 'Zone dangereuse')

		expect(renderer.root.findByType(AlertTriangle).props.color).toBe(resolveIconColor('#f59e0b'))
		expect(resolveIconColor('#f59e0b')).not.toBe('#fff')
	})

	it('keeps in-progress input when the POI changes identity but not id (a remote edit mid-typing)', async () => {
		const { renderer, queryClient } = await renderSheet(POI)

		await act(() => {
			renderer.root.findByType(TextInput).props.onChangeText('Saisie en cours')
		})
		expect(renderer.root.findByType(TextInput).props.value).toBe('Saisie en cours')

		// Same id, but a new object reference and a changed field — exactly what a
		// coordinator's rename from App PC looks like once `poi.list` refetches.
		const renamedFromElsewhere = { ...POI, name: 'Renommé par le coordinateur' }
		await updateSheet(renderer, queryClient, renamedFromElsewhere)

		expect(renderer.root.findByType(TextInput).props.value).toBe('Saisie en cours')
	})

	it('reseeds the form when a genuinely different POI (a different id) is opened', async () => {
		const { renderer, queryClient } = await renderSheet(POI)

		await act(() => {
			renderer.root.findByType(TextInput).props.onChangeText('Saisie en cours')
		})

		const otherPoi = { ...POI, id: 'poi-2', name: 'Autre POI' }
		await updateSheet(renderer, queryClient, otherPoi)

		expect(renderer.root.findByType(TextInput).props.value).toBe('Autre POI')
	})

	it('shows a message and stays mounted when the edited POI disappears from the list', async () => {
		const onClose = jest.fn()
		const { renderer, queryClient } = await renderSheet(POI, onClose)

		// Simulates MapScreen's `poi.list.find(...)` no longer finding this id —
		// a remote delete, or a rename racing a filter — as opposed to the User
		// dismissing the sheet themselves.
		await updateSheet(renderer, queryClient, null, onClose)

		expect(renderer.root.findByType(MapSheet).props.visible).toBe(true)
		expect(() => renderer.root.findByType(TextInput)).toThrow()
		expect(
			renderer.root.findAllByType(Text).some((t) => t.props.children === 'Ce point n’existe plus.'),
		).toBe(true)
		expect(onClose).not.toHaveBeenCalled()

		// Dismissing the message closes the sheet like any other close.
		await act(() => {
			findButtonByLabel(renderer, 'Fermer').props.onPress()
		})
		expect(onClose).toHaveBeenCalled()
	})

	it('shows a message in the sheet when the server refuses the save, and does not close', async () => {
		// A tRPC-shaped refusal (`data.httpStatus`/`data.code`), the shape
		// `runLiaisonGatedAction`'s classifier distinguishes from a plain transport
		// failure — see ChangeAssetSheet's own "server refuses" fixture.
		mockUpdatePoiFn.mockImplementationOnce(() =>
			Promise.reject({ data: { httpStatus: 403, code: 'FORBIDDEN' } }),
		)
		const onClose = jest.fn()
		const { renderer } = await renderSheet(POI, onClose)

		await act(async () => {
			findButtonByLabel(renderer, 'Enregistrer').props.onPress()
			await Promise.resolve().then(() => Promise.resolve())
		})

		expect(
			renderer.root
				.findAllByType(Text)
				.some((t) => t.props.children === 'Une erreur est survenue. Réessayez.'),
		).toBe(true)
		expect(onClose).not.toHaveBeenCalled()
	})
})

// `poi.update` used to fire with no offline guard at all: react-query's default
// `networkMode: 'online'` pauses a mutation fired with no transport instead of failing
// it, so it sat pending until the Liaison came back and then saved — and closed the
// sheet — in silence, long after the field User had moved on.
describe('CreatePoiSheet offline', () => {
	it('shows a readable message and never calls poi.update when saving while the Liaison is lost', async () => {
		recordTransport(false)
		const { renderer } = await renderSheet(POI)

		await act(() => {
			findButtonByLabel(renderer, 'Enregistrer').props.onPress()
		})

		expect(mockUpdatePoiFn).not.toHaveBeenCalled()
		expect(
			renderer.root
				.findAllByType(Text)
				.some(
					(t) =>
						t.props.children ===
						'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
				),
		).toBe(true)
	})

	it('saves normally once the Liaison is established again', async () => {
		const onClose = jest.fn()
		const { renderer } = await renderSheet(POI, onClose)

		await act(async () => {
			findButtonByLabel(renderer, 'Enregistrer').props.onPress()
			await Promise.resolve()
		})

		expect(mockUpdatePoiFn).toHaveBeenCalled()
		expect(onClose).toHaveBeenCalled()
	})
})
