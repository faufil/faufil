import type { OperationPerimeter } from '@faufil/domain'

import {
	type OfflineMapCardInput,
	type OfflinePackSnapshot,
	offlineMapCardState,
} from './offline-map-card'
import { buildOfflinePackMetadata } from './offline-map-pack'

const SMALL: OperationPerimeter = { west: 4.5, south: 45.5, east: 4.51, north: 45.51 }
const FRANCE: OperationPerimeter = { west: -5, south: 41, east: 9, north: 51 }
const DOWNLOADED_AT = Date.UTC(2026, 11, 21)

function pack(
	status: Partial<NonNullable<OfflinePackSnapshot['status']>> = {},
	styleId: 'streets' | 'positron' = 'streets',
): OfflinePackSnapshot {
	return {
		metadata: buildOfflinePackMetadata('op-1', 'Alpha', SMALL, DOWNLOADED_AT, styleId),
		status: {
			state: 'complete',
			percentage: 100,
			completedTileSize: 58_000_000,
			completedResourceSize: 60_000_000,
			...status,
		},
	}
}

function input(overrides: Partial<OfflineMapCardInput> = {}): OfflineMapCardInput {
	return {
		loaded: true,
		pack: null,
		error: null,
		perimeter: SMALL,
		selectedStyleId: 'streets',
		selectedPackable: true,
		...overrides,
	}
}

describe('offlineMapCardState (planche 10)', () => {
	it('waits while the native module has not answered', () => {
		expect(offlineMapCardState(input({ loaded: false }))).toEqual({ kind: 'loading' })
		expect(offlineMapCardState(input({ pack: { ...pack(), status: null } }))).toEqual({
			kind: 'loading',
		})
	})

	it('offers to download the chosen basemap when no pack exists', () => {
		expect(offlineMapCardState(input({ selectedStyleId: 'positron' }))).toEqual({
			kind: 'to-download',
			styleId: 'positron',
			large: false,
		})
	})

	it('flags a large Périmètre before downloading', () => {
		expect(offlineMapCardState(input({ perimeter: FRANCE }))).toMatchObject({
			kind: 'to-download',
			large: true,
		})
	})

	it('shows progress and size of all resources while downloading', () => {
		const status = { completedTileSize: 0, completedResourceSize: 26_000_000 }
		const state = offlineMapCardState(
			input({ pack: pack({ state: 'active', percentage: 44.6, ...status }) }),
		)
		expect(state).toMatchObject({ kind: 'downloading', percent: 45, sizeBytes: 26_000_000 })
	})

	it('is ready with its own basemap, size and date once complete', () => {
		expect(offlineMapCardState(input({ pack: pack({}, 'positron') }))).toEqual({
			kind: 'ready',
			styleId: 'positron',
			sizeBytes: 60_000_000,
			downloadedAt: DOWNLOADED_AT,
		})
	})

	it('stays ready when another basemap is chosen, even a raster one', () => {
		const state = offlineMapCardState(
			input({ pack: pack(), selectedStyleId: 'satellite', selectedPackable: false }),
		)
		expect(state).toMatchObject({ kind: 'ready', styleId: 'streets' })
	})

	it('asks to update when the Périmètre grew since the download', () => {
		const state = offlineMapCardState(input({ pack: pack(), perimeter: { ...SMALL, west: 4.4 } }))
		expect(state).toEqual({ kind: 'perimeter-changed', styleId: 'streets', change: 'grown' })
	})

	it('is interrupted when a download stopped before the end or failed', () => {
		expect(
			offlineMapCardState(input({ pack: pack({ state: 'inactive', percentage: 40 }) })),
		).toEqual({ kind: 'interrupted', styleId: 'streets', percent: 40 })
		expect(
			offlineMapCardState(input({ pack: pack({ state: 'active' }), error: 'timeout' })),
		).toMatchObject({ kind: 'interrupted', percent: 100 })
		const failed = offlineMapCardState(input({ error: 'createPack failed' }))
		expect(failed).toEqual({ kind: 'interrupted', styleId: 'streets', percent: null })
	})

	it('says to pick Rues, Sobre, Nuit or Plan IGN when the chosen basemap cannot be packed', () => {
		const state = offlineMapCardState(
			input({ selectedStyleId: 'satellite', selectedPackable: false }),
		)
		expect(state).toEqual({ kind: 'not-packable' })
	})

	it('says no Périmètre is declared when the Opération has none', () => {
		expect(offlineMapCardState(input({ perimeter: null }))).toEqual({ kind: 'no-perimeter' })
	})

	it('marks an existing pack stale, with nothing to update, when the Périmètre was removed', () => {
		expect(offlineMapCardState(input({ pack: pack(), perimeter: null }))).toMatchObject({
			kind: 'perimeter-changed',
			change: 'removed',
		})
	})

	it('reads a pack written before per-pack basemaps as a "streets" pack', () => {
		const legacy = pack()
		const { mapStyleId: _ignored, ...metadata } = legacy.metadata
		expect(offlineMapCardState(input({ pack: { ...legacy, metadata } }))).toMatchObject({
			kind: 'ready',
			styleId: 'streets',
		})
	})
})
