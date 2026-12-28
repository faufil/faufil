import type { OperationPerimeter } from '@faufil/domain'
import type { TerraDraw } from 'terra-draw'

import { roundPerimeter } from '@/lib/perimeter-draft'
import { perimeterToRectangleRing } from '@/lib/perimeter-geometry'

type FeatureId = ReturnType<TerraDraw['getFeatureId']>

// Loads a saved or suggested Périmètre into terra-draw
// as a selected rectangle, ready to move and resize. The id comes from
// terra-draw's own strategy (`getFeatureId`): its default one only accepts a
// UUID, so a fixed name like 'operation-perimeter' was refused without an
// error and the following `selectFeature` threw. `addFeatures` reports the
// refusal in its result instead of throwing; on a refusal this falls back to
// a blank rectangle draw and returns null.
// Rounded like the fields first, as terra-draw also refuses more than 9 decimals.
export function loadPerimeterIntoDraw(
	draw: TerraDraw,
	perimeter: OperationPerimeter,
): FeatureId | null {
	const id = draw.getFeatureId()
	const ring = perimeterToRectangleRing(roundPerimeter(perimeter))
	const [result] = draw.addFeatures([
		{
			type: 'Feature',
			id,
			geometry: { type: 'Polygon', coordinates: [ring] },
			properties: { mode: 'rectangle' },
		},
	])
	if (!result?.valid) {
		draw.setMode('rectangle')
		return null
	}
	draw.setMode('select')
	draw.selectFeature(id)
	return id
}
