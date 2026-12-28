import type { Layer, LayerFeature, LayerSource } from '@faufil/domain'

// `layer.tree` has no tRPC transformer: on the wire the domain's `Date`s are
// ISO strings, so the client works on these instead of the domain row types.
type OnTheWire<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] }

export type WireLayer = OnTheWire<Layer>
export type WireLayerFeature = OnTheWire<LayerFeature>
export type WireLayerSource = OnTheWire<LayerSource>
export interface WireLayerTree {
	layers: WireLayer[]
	features: WireLayerFeature[]
	sources: WireLayerSource[]
}
