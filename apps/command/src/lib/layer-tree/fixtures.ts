import type {
	WireLayer as Layer,
	WireLayerFeature as LayerFeature,
	WireLayerSource as LayerSource,
	WireLayerTree as LayerTree,
} from './types'

const date = '2026-12-20T10:00:00.000Z'

export function layer(id: string, parentLayerId: string | null, name = id, position = 0): Layer {
	return {
		id,
		operationId: 'op',
		parentLayerId,
		name,
		position,
		color: null,
		strokeWidth: null,
		fillOpacity: null,
		styleRules: null,
		defaultVisible: true,
		createdByUserId: null,
		createdAt: date,
		updatedAt: date,
	}
}

export function feature(id: string, layerId: string, name = id): LayerFeature {
	return {
		id,
		operationId: 'op',
		layerId,
		geometry: { type: 'Point', coordinates: [1, 2] },
		name,
		description: '',
		properties: {},
		color: null,
		strokeWidth: null,
		fillOpacity: null,
		position: 0,
		createdByUserId: null,
		createdAt: date,
		updatedAt: date,
	}
}

export function source(
	id: string,
	layerId: string | null,
	name = id,
	legendUrl: string | null = null,
): LayerSource {
	return {
		id,
		operationId: 'op',
		layerId,
		kind: 'tiles',
		name,
		sourceLabel: '',
		urlTemplate: 'https://example.test/{z}/{x}/{y}.png',
		attribution: '',
		legendUrl,
		defaultOpacity: 100,
		defaultVisible: true,
		imageFileRef: null,
		imageCorners: null,
		position: 0,
		createdAt: date,
	}
}

// A (A1 (f1, f2), A2, f3), B (s1), and a root source s0.
export function sampleTree(): LayerTree {
	return {
		layers: [
			layer('A', null, 'Comptage'),
			layer('A1', 'A', 'Secteurs'),
			layer('A2', 'A', 'Accès'),
			layer('B', null, 'Fonds'),
		],
		features: [
			feature('f1', 'A1', 'Secteur ouest'),
			feature('f2', 'A1', 'Secteur est'),
			feature('f3', 'A', 'Point bis'),
		],
		sources: [source('s1', 'B', 'Photo aérienne'), source('s0', null, 'Limites')],
	}
}
