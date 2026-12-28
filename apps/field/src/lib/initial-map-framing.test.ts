import { resolveOperationMapFraming } from './initial-map-framing'

// The Map tab's fallback camera framing once this device's own live
// position (`lastReading`, checked earlier in MapScreen.tsx's own
// `resolveCameraStop`, not this function's concern) isn't available yet:
// the Opération's declared Périmètre, then the extent of its positioned
// Moyens/POI — replacing the old "leave the Camera's stop empty" fallback,
// which MapLibre resolved to its own hardcoded (0, 0) world view.
describe('resolveOperationMapFraming (the map never opens on the whole planet)', () => {
	it("is 'none' when neither a Périmètre nor any point is known — caller shows an explicit acquisition state instead", () => {
		expect(resolveOperationMapFraming({ perimeter: null, points: [] })).toEqual({ kind: 'none' })
	})

	it('frames on the Périmètre when one is declared, even with positioned Moyens/POI also available', () => {
		const result = resolveOperationMapFraming({
			perimeter: { west: 2, south: 45, east: 3, north: 46 },
			points: [{ lat: 48.8566, lon: 2.3522 }],
		})
		expect(result).toEqual({
			kind: 'bounds',
			sw: { lat: 45, lon: 2 },
			ne: { lat: 46, lon: 3 },
		})
	})

	it('falls back to the Moyens/POI extent when no Périmètre is declared', () => {
		const result = resolveOperationMapFraming({
			perimeter: null,
			points: [
				{ lat: 45.75, lon: 4.85 },
				{ lat: 45.8, lon: 4.9 },
			],
		})
		expect(result.kind).toBe('bounds')
	})

	it('falls back to a single point when exactly one Moyen/POI is known and no Périmètre is declared', () => {
		const point = { lat: 45.75, lon: 4.85 }
		expect(resolveOperationMapFraming({ perimeter: null, points: [point] })).toEqual({
			kind: 'point',
			center: point,
		})
	})

	it('treats an undefined Périmètre the same as null (operation.get may not have loaded yet)', () => {
		expect(resolveOperationMapFraming({ perimeter: undefined, points: [] })).toEqual({
			kind: 'none',
		})
	})
})
