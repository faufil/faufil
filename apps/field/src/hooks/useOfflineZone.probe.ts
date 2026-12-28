// Test probe for useOfflineZone: a Périmètre and a pack the test can change.
import type { OperationPerimeter } from '@faufil/domain'
import { createElement, useState } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { OfflinePackSnapshot } from '../lib/offline-map-card'
import type { useOfflineMapPack } from './useOfflineMapPack'
import { useOfflineZone } from './useOfflineZone'

export const DIE: OperationPerimeter = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }

const NO_PACK = {
	pack: null,
	loaded: true,
	error: null,
	busy: false,
	download: jest.fn(),
	resume: jest.fn(),
	remove: jest.fn(),
} as unknown as ReturnType<typeof useOfflineMapPack>

const PACK_METADATA = {
	operationId: 'op-1',
	operationName: 'Veille',
	...DIE,
	downloadedAt: 0,
	mapStyleId: 'streets' as const,
}

export function packAt(status: OfflinePackSnapshot['status']): OfflinePackSnapshot {
	return { metadata: PACK_METADATA, status }
}

export function renderProbe() {
	let setPerimeter!: (perimeter: OperationPerimeter | null) => void
	let setPack!: (pack: OfflinePackSnapshot | null) => void
	let result!: ReturnType<typeof useOfflineZone>

	function Probe() {
		const [perimeter, setPerimeterState] = useState<OperationPerimeter | null>(DIE)
		const [pack, setPackState] = useState<OfflinePackSnapshot | null>(null)
		setPerimeter = setPerimeterState
		setPack = setPackState
		result = useOfflineZone({
			offlinePack: { ...NO_PACK, pack },
			operationId: 'op-1',
			operationName: 'Veille',
			perimeter,
			mapStyleId: 'streets',
			packUrl: () => 'https://tiles.example/style.json',
			toggleMapSettings: () => {},
		})
		return null
	}

	act(() => {
		TestRenderer.create(createElement(Probe))
	})
	return {
		setPerimeter: (perimeter: OperationPerimeter | null) => act(() => setPerimeter(perimeter)),
		setPack: (pack: OfflinePackSnapshot | null) => act(() => setPack(pack)),
		current: () => result,
	}
}
