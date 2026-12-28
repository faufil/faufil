import { describe, expect, it } from 'vitest'

import {
	INVALID_MAP_LAYER_URL_TEMPLATE,
	createMapLayerInputSchema,
	createMapLayerTemplateInputSchema,
	isValidMapLayerUrlTemplate,
} from './map-layer'

describe('isValidMapLayerUrlTemplate', () => {
	it('accepts an XYZ raster template', () => {
		expect(
			isValidMapLayerUrlTemplate('https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png'),
		).toBe(true)
	})

	it('accepts a WMTS template carrying the same three placeholders', () => {
		expect(
			isValidMapLayerUrlTemplate(
				'https://data.geopf.fr/wmts?SERVICE=WMTS&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
			),
		).toBe(true)
	})

	it('rejects a plain WMS endpoint with no tile placeholders (design 2e)', () => {
		expect(isValidMapLayerUrlTemplate('https://sig.val.test/geoserver/dfci/wms?service=WMS')).toBe(
			false,
		)
	})

	it('rejects http:// (a calque requires https)', () => {
		expect(isValidMapLayerUrlTemplate('http://example.com/{z}/{x}/{y}.png')).toBe(false)
	})

	it('rejects a template missing just one placeholder', () => {
		expect(isValidMapLayerUrlTemplate('https://example.com/{z}/{x}/fixed.png')).toBe(false)
	})
})

// Organization tier (the catalog an Admin maintains).
describe('createMapLayerTemplateInputSchema', () => {
	const validInput = {
		organizationId: '018f5b8a-0000-7000-8000-000000000001',
		name: 'Cadastre',
		sourceLabel: 'Etalab',
		urlTemplate: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
		attribution: '© Etalab, DGFiP',
		defaultOpacity: 60,
	}

	it('accepts a well-formed input', () => {
		expect(createMapLayerTemplateInputSchema.parse(validInput)).toEqual(validInput)
	})

	it('rejects an invalid urlTemplate with the sentinel message', () => {
		const result = createMapLayerTemplateInputSchema.safeParse({
			...validInput,
			urlTemplate: 'https://sig.val.test/geoserver/dfci/wms?service=WMS',
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues[0]?.message).toBe(INVALID_MAP_LAYER_URL_TEMPLATE)
		}
	})

	it('rejects an opacity outside 10-100', () => {
		expect(
			createMapLayerTemplateInputSchema.safeParse({ ...validInput, defaultOpacity: 5 }).success,
		).toBe(false)
		expect(
			createMapLayerTemplateInputSchema.safeParse({ ...validInput, defaultOpacity: 105 }).success,
		).toBe(false)
	})
})

// Operation tier (the per-Operation copy), same validation
// rules on an `operationId` scope instead of `organizationId`.
describe('createMapLayerInputSchema', () => {
	const validInput = {
		operationId: '018f5b8a-0000-7000-8000-000000000002',
		name: 'Cadastre',
		sourceLabel: 'Etalab',
		urlTemplate: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
		attribution: '© Etalab, DGFiP',
		defaultOpacity: 60,
	}

	it('accepts a well-formed input', () => {
		expect(createMapLayerInputSchema.parse(validInput)).toEqual(validInput)
	})

	it('rejects an invalid urlTemplate with the sentinel message', () => {
		const result = createMapLayerInputSchema.safeParse({
			...validInput,
			urlTemplate: 'https://sig.val.test/geoserver/dfci/wms?service=WMS',
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues[0]?.message).toBe(INVALID_MAP_LAYER_URL_TEMPLATE)
		}
	})

	it('rejects an opacity outside 10-100', () => {
		expect(createMapLayerInputSchema.safeParse({ ...validInput, defaultOpacity: 5 }).success).toBe(
			false,
		)
		expect(
			createMapLayerInputSchema.safeParse({ ...validInput, defaultOpacity: 105 }).success,
		).toBe(false)
	})
})
