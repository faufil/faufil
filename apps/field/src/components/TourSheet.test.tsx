import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { TourGestures } from '../hooks/useTourGestures'
import { buildTourView } from '../lib/tour-view'
import { TourSheet } from './TourSheet'

type Props = Parameters<typeof TourSheet>[0]

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let renderer: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	if (renderer) await act(() => renderer?.unmount())
	renderer = null
})

const pois = new Map(
	[
		['a', 'Point d’écoute 4', 45.0],
		['b', 'Roselière nord', 45.001],
		['c', 'PC3', 45.002],
	].map(([id, name, lat]) => [
		id as string,
		{ id: id as string, name: name as string, lat: lat as number, lon: 5.0 },
	]),
)
const stop = (
	id: string,
	poiId: string,
	rank: number,
	extra: { pinned?: boolean; createdByUserId?: string | null } = {},
) => ({
	id,
	poiId,
	rank,
	pinned: false,
	createdByUserId: 'pc' as string | null,
	...extra,
})

function gesturesMock(overrides: Partial<TourGestures> = {}): TourGestures {
	return {
		advance: jest.fn(),
		addStop: jest.fn(),
		removeStop: jest.fn(),
		removeHead: jest.fn(),
		reorder: jest.fn(),
		feedbackKey: null,
		busy: false,
		...overrides,
	}
}

interface Options {
	head?: { poiId: string; arrivedAt: string | null; dispatchId?: string | null } | null
	stops?: ReturnType<typeof stop>[]
	canReorder?: boolean
	readOnly?: boolean
	headStatus?: string | null
	gestures?: TourGestures
}

async function renderSheet(options: Options) {
	const stops = options.stops ?? []
	const view = buildTourView({
		head:
			options.head === undefined
				? { poiId: 'a', arrivedAt: null, dispatchId: 'dispatch-1' }
				: options.head,
		stops,
		pois,
		myUserId: 'me',
		from: { lat: 44.999, lon: 5.0 },
	})
	const gestures = options.gestures ?? gesturesMock()
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(TourSheet, {
					visible: true,
					onClose: jest.fn(),
					assetId: 'asset-1',
					view,
					stopIds: [...stops].sort((x, y) => x.rank - y.rank).map((s) => s.id),
					headStatus: options.headStatus ?? null,
					gestures,
					canReorder: options.canReorder ?? false,
					readOnly: options.readOnly ?? false,
				}),
			),
		)
	})
	return { root: (renderer as TestRenderer.ReactTestRenderer).root, gestures }
}

const texts = (root: TestRenderer.ReactTestInstance) =>
	root.findAll((n) => String(n.type) === 'Text').map((n) => n.children.join(''))

const byId = (root: TestRenderer.ReactTestInstance, testID: string) =>
	root.findAll((n) => n.props.testID === testID && typeof n.type !== 'string')

const byLabel = (root: TestRenderer.ReactTestInstance, label: string) =>
	root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label)

describe('TourSheet (planche 22)', () => {
	it('lists the POI in progress, then the planned POI with their origin', async () => {
		const { root } = await renderSheet({
			headStatus: 'En route · 1,2 km · 4 min',
			stops: [
				stop('s1', 'b', 1, { createdByUserId: null }),
				stop('s2', 'c', 2, { createdByUserId: 'me', pinned: true }),
			],
		})
		const all = texts(root).join('|')
		expect(all).toContain('Tournée')
		expect(all).toContain('Point d’écoute 4|En route · 1,2 km · 4 min')
		expect(all).not.toContain('plus loin') // By the paths, see TourSheet.figures.test
		expect(all).toContain('PC3|Épinglé') // No « Ajouté par vous »
		// Every row has its menu, the POI in progress included.
		expect(byLabel(root, 'Actions pour Point d’écoute 4').length).toBeGreaterThan(0)
		expect(byId(root, 'tour-row-menu-s1').length).toBeGreaterThan(0)
		expect(byId(root, 'tour-row-menu-s2').length).toBeGreaterThan(0)
	})

	it('shows a reached head as « Atteint », then the next POI', async () => {
		const { root } = await renderSheet({
			head: { poiId: 'a', arrivedAt: '2026-12-21T10:00:00Z' },
			stops: [stop('s1', 'b', 1)],
		})
		const all = texts(root).join('|')
		expect(all).toContain('Atteint')
		expect(all).toContain('Roselière nord|Ajouté')
	})

	it('removes a planned POI from its menu, without confirmation', async () => {
		const { root, gestures } = await renderSheet({ stops: [stop('s1', 'b', 1)] })
		const [menu] = byId(root, 'tour-row-menu-s1')
		await act(() => menu?.props.onPress())
		const [remove] = byId(root, 'tour-remove-s1')
		expect(texts(root).join('|')).toContain('Retirer de ma tournée')
		await act(() => remove?.props.onPress())
		expect(gestures.removeStop).toHaveBeenCalledWith('s1')
	})

	it('opens no menu when the sheet opens', async () => {
		const { root } = await renderSheet({ stops: [stop('s1', 'b', 1)] })
		expect(texts(root).join('|')).not.toContain('Retirer de ma tournée')
	})

	it('ends the Dépêche in progress from its menu, without confirmation', async () => {
		const { root, gestures } = await renderSheet({ stops: [stop('s1', 'b', 1)] })
		await act(() => byId(root, 'tour-row-menu-head-a')[0]?.props.onPress())
		expect(texts(root).join('|')).toContain('Retirer de ma tournée')
		await act(() => byId(root, 'tour-remove-head-a')[0]?.props.onPress())
		expect(gestures.removeHead).toHaveBeenCalledWith('dispatch-1')
		expect(gestures.removeStop).not.toHaveBeenCalled()
		// The menu closes: nothing left to tap a second time.
		expect(byId(root, 'tour-remove-head-a')).toHaveLength(0)
	})

	it('drops the open menu of the POI in progress once it is reached', async () => {
		const stops = [stop('s1', 'b', 1)]
		const { root } = await renderSheet({ stops })
		await act(() => byId(root, 'tour-row-menu-head-a')[0]?.props.onPress())
		const reached = buildTourView({
			head: { poiId: 'a', arrivedAt: '2026-12-21T10:00:00Z' },
			stops,
			pois,
			myUserId: 'me',
			from: null,
		})
		const sheet = root.findByType(TourSheet)
		await act(() =>
			renderer?.update(
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(TourSheet, { ...(sheet.props as Props), view: reached }),
				),
			),
		)
		expect(byId(root, 'tour-remove-head-a')).toHaveLength(0)
	})

	it('offers no menu on a reached POI', async () => {
		const { root } = await renderSheet({
			head: { poiId: 'a', arrivedAt: '2026-12-21T10:00:00Z', dispatchId: 'dispatch-1' },
			stops: [stop('s1', 'b', 1)],
		})
		expect(byId(root, 'tour-row-menu-head-a')).toHaveLength(0)
		expect(byId(root, 'tour-row-menu-s1').length).toBeGreaterThan(0)
	})

	it('only offers « Réorganiser » when the Operation allows it', async () => {
		const off = await renderSheet({ stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)] })
		expect(byId(off.root, 'tour-reorder')).toHaveLength(0)
		await act(() => renderer?.unmount())
		const on = await renderSheet({
			stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)],
			canReorder: true,
		})
		expect(byId(on.root, 'tour-reorder').length).toBeGreaterThan(0)
		expect(texts(on.root).join('|')).toContain('Réorganiser')
	})

	it('reorders with up/down buttons a screen reader can reach, sent once on « Terminé »', async () => {
		const { root, gestures } = await renderSheet({
			stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)],
			canReorder: true,
		})
		await act(() => byId(root, 'tour-reorder')[0]?.props.onPress())
		// The first POI can't go up.
		expect(byLabel(root, 'Monter Roselière nord')[0]?.props.accessibilityState).toEqual({
			disabled: true,
		})
		await act(() => byLabel(root, 'Descendre Roselière nord')[0]?.props.onPress())
		await act(() => byId(root, 'tour-reorder')[0]?.props.onPress())
		expect(gestures.reorder).toHaveBeenCalledWith('asset-1', ['s2', 's1'])
	})

	it('offers no action to an Observateur, who reads the Tournée only', async () => {
		const { root } = await renderSheet({
			stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)],
			canReorder: true,
			readOnly: true,
		})
		expect(texts(root).join('|')).toContain('Roselière nord')
		expect(byId(root, 'tour-reorder')).toHaveLength(0)
		expect(byId(root, 'tour-row-menu-s1')).toHaveLength(0)
		expect(byId(root, 'tour-row-menu-head-a')).toHaveLength(0)
		expect(texts(root).join('|')).not.toContain('Retirer de ma tournée')
	})

	it('shows the refusal when a gesture could not go through', async () => {
		const { root } = await renderSheet({
			stops: [stop('s1', 'b', 1)],
			gestures: gesturesMock({ feedbackKey: 'field.tour.offlineRefused' }),
		})
		expect(texts(root).join('|')).toContain('Pas de liaison')
	})
})
