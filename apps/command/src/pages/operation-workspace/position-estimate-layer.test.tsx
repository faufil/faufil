import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import type { CSSProperties, ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { AssetTypeRow } from '@/components/type-dialogs'
import { setShowPositionEstimate } from '@/lib/position-estimate-preference'

import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'
import { PositionEstimateLayer, type PositionEstimateLayerProps } from './position-estimate-layer'

// On the map: what is asked of the server, and what is drawn. MapLibre needs
// WebGL, absent under JSDOM: its Source and Marker become plain elements.
vi.mock('react-map-gl/maplibre', () => ({
	Source: ({ id, data }: { id: string; data: { features: unknown[] } }) => (
		<div data-testid={id} data-count={data.features.length} />
	),
	Layer: () => null,
	Marker: ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
		<div style={style}>{children}</div>
	),
}))

const server = vi.hoisted(() => ({ areaCalls: [] as string[], speedCalls: 0 }))
const ESTIMATE_MINUTES = vi.hoisted(() => ({ vehicleMinutes: 60, pedestrianMinutes: 180 }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		routing: {
			reachableArea: {
				queryOptions: (input: { assetId: string }) => ({
					queryKey: ['reachableArea', input],
					queryFn: () => {
						server.areaCalls.push(input.assetId)
						return { status: 'circle', radiusMeters: 900 }
					},
				}),
			},
		},
		position: {
			estimateMinutes: {
				queryOptions: (input: { operationId: string }) => ({
					queryKey: ['estimateMinutes', input],
					// Answers late, like the server: only the copy put in the cache by renderLayer
					// lets the layer pick its candidates on the first render.
					queryFn: () => new Promise((resolve) => setTimeout(() => resolve(ESTIMATE_MINUTES), 5)),
				}),
			},
			listAverageSpeeds: {
				queryOptions: (input: { operationId: string }) => ({
					queryKey: ['listAverageSpeeds', input],
					queryFn: () => {
						server.speedCalls += 1
						return [{ assetId: 'car', speedMetersPerSecond: 10 }]
					},
				}),
			},
		},
	}),
}))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
afterEach(() => {
	window.localStorage.clear()
	server.areaCalls = []
	server.speedCalls = 0
})

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000)
const position = (assetId: string, overrides: Partial<LivePosition> = {}): LivePosition =>
	({
		assetId,
		operationId: 'op',
		lat: 44.7,
		lon: 5.4,
		accuracy: null,
		heading: 90,
		speed: 1.5,
		lastCapturedAt: minutesAgo(10),
		createdAt: minutesAgo(10),
		updatedAt: minutesAgo(10),
		places: [],
		...overrides,
	}) as LivePosition
const asset = (id: string, statusId = 'available'): AssetRow =>
	({ id, name: id, statusId, assetTypeId: id === 'car' ? 'vehicle' : 'foot' }) as AssetRow
const status = (id: string, code: string): [string, AssetStatusRow] => [
	id,
	{ id, code, color: '#16a34a' } as AssetStatusRow,
]

const props = (
	overrides: Partial<PositionEstimateLayerProps> = {},
): PositionEstimateLayerProps => ({
	operationId: 'op',
	replayActive: false,
	assets: [asset('patrol')],
	assetTypeById: new Map([
		['foot', { id: 'foot', profile: 'pedestrian', icon: 'Footprints' } as AssetTypeRow],
		['vehicle', { id: 'vehicle', profile: 'vehicle', icon: 'Car' } as AssetTypeRow],
	]),
	statusById: new Map([status('available', 'available'), status('pause', 'unavailable')]),
	positions: { patrol: position('patrol'), car: position('car') },
	assignments: [],
	routes: [],
	selectedAssetIds: new Set(),
	hoveredAssetId: null,
	alarmedAssetIds: new Set(),
	filteredOutAssetIds: new Set(),
	assetColors: new Map([
		['patrol', '#16a34a'],
		['car', '#16a34a'],
	]),
	dimmed: false,
	cameraBearing: 0,
	onToggleSelect: vi.fn(),
	...overrides,
})

const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})

async function renderLayer(layerProps: PositionEstimateLayerProps) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	// The durations of the Organisation are loaded before the layer mounts, so a check that
	// nothing was asked of the server means it, not that the durations had not arrived yet.
	client.setQueryData(['estimateMinutes', { operationId: 'op' }], ESTIMATE_MINUTES)
	const tree = (next: PositionEstimateLayerProps) => (
		<QueryClientProvider client={client}>
			<I18nextProvider i18n={i18n}>
				<PositionEstimateLayer {...next} />
			</I18nextProvider>
		</QueryClientProvider>
	)
	const view = render(tree(layerProps))
	await settle()
	return {
		unmount: view.unmount,
		rerender: async (next: PositionEstimateLayerProps) => {
			view.rerender(tree(next))
			await settle()
		},
	}
}

describe('PositionEstimateLayer', () => {
	it('asks nothing and draws nothing while the box is unchecked', async () => {
		await renderLayer(props())
		expect(server.areaCalls).toEqual([])
		expect(server.speedCalls).toBe(0)
		expect(screen.queryByTestId('position-estimate-ghost')).toBeNull()
	})

	it('shows the point fantôme of a Moyen on foot, its zone and label only on hover', async () => {
		setShowPositionEstimate(true)
		const view = await renderLayer(props())
		expect(server.areaCalls).toEqual(['patrol'])
		expect(await screen.findByTestId('position-estimate-ghost')).toBeTruthy()
		expect(screen.getByTestId('position-estimate-lines-source').dataset.count).toBe('1')
		expect(screen.getByTestId('position-estimate-zones-source').dataset.count).toBe('0')
		expect(screen.queryByTestId('position-estimate-ghost-label')).toBeNull()

		await view.rerender(props({ hoveredAssetId: 'patrol' }))
		expect(server.areaCalls).toEqual(['patrol'])
		expect(screen.getByTestId('position-estimate-zones-source').dataset.count).toBe('1')
		expect(screen.getByTestId('position-estimate-ghost-label').textContent).toBe(
			'Estimé, vu il y a 10 min',
		)
	})

	it('draws the point fantôme above the route pill that appears on hover', async () => {
		// The « ~15 min » pill of the route is a Marker with no z-index, mounted on hover after
		// the ghost: without one of its own, the ghost slips under it and loses the hover.
		setShowPositionEstimate(true)
		await renderLayer(props({ hoveredAssetId: 'patrol' }))
		const ghost = await screen.findByTestId('position-estimate-ghost')
		expect((ghost.parentElement as HTMLElement).style.zIndex).toBe('1')
	})

	it('moves a Moyen on its route at its average speed, with no zone outside an Alerte', async () => {
		setShowPositionEstimate(true)
		const geometry = {
			type: 'LineString' as const,
			coordinates: [
				[5.4, 44.7],
				[5.6, 44.7],
			] as [number, number][],
		}
		await renderLayer(
			props({
				assets: [asset('car')],
				assignments: [
					{ id: 'd', assetId: 'car', poiId: 'p', targetAssetId: null, arrivedAt: null },
				],
				routes: [
					{
						poiAssignmentId: 'd',
						status: 'ok',
						geometry,
						distanceMeters: 16_000,
						durationSeconds: 900,
					},
				],
			}),
		)
		expect(server.speedCalls).toBe(1)
		expect(server.areaCalls).toEqual([])
		expect(await screen.findByTestId('position-estimate-ghost')).toBeTruthy()
		expect(screen.getByTestId('position-estimate-lines-source').dataset.count).toBe('0')
	})

	it('estimates nothing in the Rejeu, in Pause, with a fresh position, or for a dispersed crew', async () => {
		setShowPositionEstimate(true)
		const place = { key: 'user:u', kind: 'user', name: 'Léa', lat: 44.7, lon: 5.4, muted: false }
		const dispersed = { places: [{ ...place, capturedAt: minutesAgo(10).toISOString() }] }
		for (const overrides of [
			{ replayActive: true },
			{ assets: [asset('patrol', 'pause')] },
			{
				positions: { patrol: position('patrol', { lastCapturedAt: minutesAgo(1).toISOString() }) },
			},
			{ positions: { patrol: position('patrol', dispersed as Partial<LivePosition>) } },
		]) {
			const view = await renderLayer(props(overrides))
			expect(screen.queryByTestId('position-estimate-ghost')).toBeNull()
			view.unmount()
		}
		expect(server.areaCalls).toEqual([])
	})
})
