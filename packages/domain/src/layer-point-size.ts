import { z } from 'zod'

// No import from the rest of the domain: layer-style-rules reads this file and
// layer-attributes reads layer-style-rules (hence layer-point-radius).
// « Taille des points » : « Fixe » (the 10 px square) or a
// disc sized by a number attribute. The disc's area follows the value, not its
// radius, or the large points would look exaggerated: a value four times larger
// gives four times the area. `max` is the value that takes the large radius,
// saved with the style like the steps' bounds. The size does not change with
// the zoom.
export const DEFAULT_MIN_POINT_RADIUS = 5
export const DEFAULT_MAX_POINT_RADIUS = 22
export const MAX_POINT_RADIUS = 40

const radiusSchema = z.number().int().min(1).max(MAX_POINT_RADIUS)

export const sizeRuleSchema = z
	.discriminatedUnion('mode', [
		z.object({ mode: z.literal('fixed') }),
		z.object({
			mode: z.literal('attribute'),
			attribute: z.string().min(1).max(100),
			minRadius: radiusSchema,
			maxRadius: radiusSchema,
			max: z.number().finite(),
		}),
	])
	.refine((rule) => rule.mode === 'fixed' || rule.minRadius <= rule.maxRadius, {
		path: ['maxRadius'],
	})
export type SizeRule = z.infer<typeof sizeRuleSchema>
export type AttributeSizeRule = Extract<SizeRule, { mode: 'attribute' }>

// The radius of a point for a value: an absent or negative value, or one too
// small, takes the small radius; nothing grows past the large one.
export function pointRadius(rule: AttributeSizeRule, value: number | null): number {
	if (value === null || value <= 0 || rule.max <= 0) return rule.minRadius
	const radius = rule.maxRadius * Math.sqrt(value / rule.max)
	return Math.min(rule.maxRadius, Math.max(rule.minRadius, radius))
}

// The rule for a number attribute whose largest value is `max`, keeping the
// radii `previous` already set.
export function attributeSizeRule(
	attribute: string,
	max: number | null,
	previous: SizeRule | undefined,
): AttributeSizeRule {
	const radii =
		previous?.mode === 'attribute'
			? { minRadius: previous.minRadius, maxRadius: previous.maxRadius }
			: { minRadius: DEFAULT_MIN_POINT_RADIUS, maxRadius: DEFAULT_MAX_POINT_RADIUS }
	return { mode: 'attribute', attribute, ...radii, max: max ?? 0 }
}

// Whether a Calque lié may hold points, from the geometry GDAL writes per layer
// in the PMTiles `tilestats`. GDAL names one geometry per layer even when it
// mixes several, so a layer it does not describe counts as having points.
export function hasPointGeometry(metadata: unknown): boolean {
	const tilestats = (metadata as { tilestats?: { layers?: unknown } } | null)?.tilestats
	const layers = Array.isArray(tilestats?.layers) ? (tilestats.layers as unknown[]) : []
	if (layers.length === 0) return true
	return layers.some((layer) => {
		const geometry = (layer as { geometry?: unknown } | null)?.geometry
		return typeof geometry !== 'string' || /point/i.test(geometry)
	})
}
