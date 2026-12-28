import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { computeSpiderfyOffsets } from '@/lib/asset-spiderfy'
import { markerRefKey } from '@/lib/marker-ref-key'

import { ASSET_MARKER_TEARDROP_HEIGHT } from './asset-marker-view'
import { bubblePopupOffset } from './message-bubble-anchor'
import { useMessageMapBubble } from './message-map-bubble-host'
import type { MessageRow } from './messages-row-types'
import type { AssetRow, LivePosition } from './operation-map-types'
import { useMarkerLayout } from './use-marker-layout'

// The Popup's props are what decide where the tip lands: rendered as data attributes.
vi.mock('react-map-gl/maplibre', () => ({
	Popup: (props: {
		longitude: number
		latitude: number
		offset: [number, number]
		onClose: () => void
		children: ReactNode
	}) => (
		<div
			data-testid="bubble-popup"
			data-lon={props.longitude}
			data-lat={props.latitude}
			data-offset={JSON.stringify(props.offset)}
		>
			{props.children}
			{/* Stands in for a click on the map, which maplibre turns into the Popup's close. */}
			<button type="button" data-testid="map-click" onClick={props.onClose} />
		</div>
	),
}))

function message(id: string, authorAssetId: string | null): MessageRow {
	return {
		id,
		text: `texte ${id}`,
		urgent: false,
		createdAt: '2026-12-23T10:00:00.000Z',
		capturedAt: null,
		lat: 45.75,
		lon: 4.85,
		authorAssetId,
		isDescending: false,
		targetType: 'operation',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
	} as unknown as MessageRow
}

type Lone = { lon: number; lat: number }
const A1: Lone = { lon: 4.8, lat: 45.7 }
// Half the teardrop, scaled by the locate pulse (`scale-125`).
const REACH = Math.ceil((ASSET_MARKER_TEARDROP_HEIGHT / 2) * 1.25)
const lone = (id: string) => ({
	ids: [markerRefKey('asset', id)],
	anchor: { x: 0, y: 0 },
	separationPx: 30,
})

function mapRef(inView: boolean) {
	return {
		current: { getBounds: () => ({ contains: () => inView }) },
	} as unknown as React.RefObject<MapRef | null>
}

type Props = {
	allMessages: MessageRow[]
	markerClusters: ReturnType<typeof lone>[]
	markerById: Map<string, Lone>
	inView?: boolean
}

function renderBubble(initial: Props) {
	return renderHook(
		({ allMessages, markerClusters, markerById, inView = true }: Props) =>
			useMessageMapBubble(
				{
					allMessages,
					replayActive: false,
					mapRef: mapRef(inView),
					viewportVersion: 0,
					assets: [{ id: 'a1', name: 'Twingo' }],
				},
				{ markerClusters, markerById, poiPositionById: new Map(), assetPadById: new Map() },
			),
		{ initialProps: initial },
	)
}

// The list loads once (old messages never open a bubble), then `m-new` arrives.
function arriveFrom(authorAssetId: string | null, props: Omit<Props, 'allMessages'>) {
	const view = renderBubble({ ...props, allMessages: [] })
	act(() => view.rerender({ ...props, allMessages: [message('m-new', authorAssetId)] }))
	return view
}

const popup = () => screen.getByTestId('bubble-popup')

beforeEach(() => {
	vi.useFakeTimers()
})
afterEach(() => {
	vi.useRealTimers()
})

describe('useMessageMapBubble', () => {
	it('opens above the author Moyen, not at the message position', () => {
		const { result } = arriveFrom('a1', {
			markerClusters: [lone('a1')],
			markerById: new Map([['a1', A1]]),
		})
		expect(result.current.dock).toBeNull()
		render(<div>{result.current.anchored}</div>)
		expect(Number(popup().dataset.lon)).toBe(A1.lon)
		expect(Number(popup().dataset.lat)).toBe(A1.lat)
		expect(JSON.parse(popup().dataset.offset ?? '')).toEqual([0, -(REACH + 3)])
	})

	it('points at the Moyen fanned out in a ring', () => {
		const a2 = { lon: 4.8002, lat: 45.7002 }
		const ring = {
			ids: [markerRefKey('asset', 'a2'), markerRefKey('asset', 'a1')],
			anchor: { x: 0, y: 0 },
			separationPx: 30,
		}
		const { result } = arriveFrom('a1', {
			markerClusters: [ring],
			markerById: new Map([
				['a1', A1],
				['a2', a2],
			]),
		})
		render(<div>{result.current.anchored}</div>)
		const offsets = computeSpiderfyOffsets(2, 30)
		expect(Number(popup().dataset.lon)).toBeCloseTo((A1.lon + a2.lon) / 2)
		expect(JSON.parse(popup().dataset.offset ?? '')).toEqual([
			offsets[1].dx,
			offsets[1].dy - REACH - 3,
		])
	})

	it('points at the counted point holding the Moyen', () => {
		const ids = Array.from({ length: 9 }, (_, index) => `g${index}`)
		const pile = {
			ids: ids.map((id) => markerRefKey('asset', id)),
			anchor: { x: 0, y: 0 },
			separationPx: 30,
		}
		const { result } = arriveFrom('g4', {
			markerClusters: [pile],
			markerById: new Map(ids.map((id, index) => [id, { lon: index, lat: 1 }])),
		})
		render(<div>{result.current.anchored}</div>)
		expect(Number(popup().dataset.lon)).toBe(4)
		expect(JSON.parse(popup().dataset.offset ?? '')).toEqual([0, -19])
	})

	it('follows the Moyen when it moves, without restarting the bar', () => {
		const { result, rerender } = arriveFrom('a1', {
			markerClusters: [lone('a1')],
			markerById: new Map([['a1', A1]]),
		})
		const cycle = result.current.bubbleQueue.cycle
		act(() => vi.advanceTimersByTime(3000))
		rerender({
			allMessages: [message('m-new', 'a1')],
			markerClusters: [lone('a1')],
			markerById: new Map([['a1', { lon: 4.81, lat: 45.71 }]]),
		})
		render(<div>{result.current.anchored}</div>)
		expect(Number(popup().dataset.lon)).toBe(4.81)
		expect(result.current.bubbleQueue.cycle).toBe(cycle)
	})

	it('closes on a click on the map, and leaves nothing behind', () => {
		const { result } = arriveFrom('a1', {
			markerClusters: [lone('a1')],
			markerById: new Map([['a1', A1]]),
		})
		const view = render(<div>{result.current.anchored}</div>)
		act(() => fireEvent.click(screen.getByTestId('map-click')))
		expect(result.current.bubbleQueue.openId).toBeNull()
		expect(result.current.anchored).toBeNull()
		expect(result.current.dock).toBeNull()
		view.unmount()
	})

	it('docks « hors de la vue » when the Moyen is out of view', () => {
		const { result } = arriveFrom('a1', {
			markerClusters: [lone('a1')],
			markerById: new Map([['a1', A1]]),
			inView: false,
		})
		expect(result.current.anchored).toBeNull()
		render(<div>{result.current.dock}</div>)
		expect(screen.getByText(/workspace\.messages\.outOfView/)).not.toBeNull()
	})

	it('docks « sans position » when the Moyen has no marker', () => {
		const { result } = arriveFrom('a1', { markerClusters: [], markerById: new Map() })
		expect(result.current.anchored).toBeNull()
		render(<div>{result.current.dock}</div>)
		expect(screen.getByText(/workspace\.messages\.noPosition/)).not.toBeNull()
	})

	it('docks « sans position » when the author is on no Moyen', () => {
		const { result } = arriveFrom(null, {
			markerClusters: [lone('a1')],
			markerById: new Map([['a1', A1]]),
		})
		expect(result.current.anchored).toBeNull()
		render(<div>{result.current.dock}</div>)
		expect(screen.getByText(/workspace\.messages\.noPosition/)).not.toBeNull()
	})
})

describe('bubblePopupOffset', () => {
	// The tip lands past the marker's reach, so the marker under it stays clickable.
	it('clears the Moyen marker, its badges, and a counted point', () => {
		const at = { lon: 0, lat: 0, offset: [0, 0] as [number, number] }
		expect(-bubblePopupOffset({ ...at, grouped: false })[1]).toBeGreaterThan(REACH)
		expect(-bubblePopupOffset({ ...at, grouped: false }, 8)[1]).toBeGreaterThan(REACH + 8)
		expect(-bubblePopupOffset({ ...at, grouped: true })[1]).toBeGreaterThan(16)
	})
})

describe('ten messages from a stopped Moyen', () => {
	it('leave its marker alone at its position, the bubble above it', () => {
		const position = {
			assetId: 'a1',
			lat: A1.lat,
			lon: A1.lon,
			heading: null,
			lastCapturedAt: new Date().toISOString(),
		} as unknown as LivePosition
		const map = {
			current: {
				project: ([lon, lat]: [number, number]) => ({ x: lon * 1e5, y: lat * 1e5 }),
				getBounds: () => ({ contains: () => true }),
			},
		} as unknown as React.RefObject<MapRef | null>
		const render10 = (allMessages: MessageRow[]) => {
			const layout = useMarkerLayout({
				mapRef: map,
				mapLoaded: true,
				viewportVersion: 0,
				markerPositions: { a1: position },
				assetById: new Map([['a1', { id: 'a1', name: 'Twingo' } as AssetRow]]),
				pois: [],
				showAssetLabels: false,
				showPoiLabels: false,
				hoveredAssetId: null,
				hoveredPoiId: null,
				selectedAssetIds: new Set(),
				assetPadById: new Map(),
			})
			const bubble = useMessageMapBubble(
				{
					allMessages,
					replayActive: false,
					mapRef: map,
					viewportVersion: 0,
					assets: [{ id: 'a1', name: 'Twingo' }],
				},
				{
					markerClusters: layout.markerClusters,
					markerById: layout.markerById,
					poiPositionById: layout.poiPositionById,
					assetPadById: new Map(),
				},
			)
			return { layout, bubble }
		}
		const { result, rerender } = renderHook(({ messages }) => render10(messages), {
			initialProps: { messages: [] as MessageRow[] },
		})
		const ten = Array.from({ length: 10 }, (_, index) => message(`m${index}`, 'a1'))
		act(() => rerender({ messages: ten }))

		expect(result.current.layout.markerClusters).toEqual([
			expect.objectContaining({ ids: [markerRefKey('asset', 'a1')] }),
		])
		expect(result.current.bubble.bubbleQueue.othersCount).toBe(9)
		render(<div>{result.current.bubble.anchored}</div>)
		expect(Number(popup().dataset.lon)).toBe(A1.lon)
		expect(JSON.parse(popup().dataset.offset ?? '')).toEqual([0, -(REACH + 3)])
	})
})
