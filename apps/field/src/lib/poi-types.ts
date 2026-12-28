import type { RouterOutputs } from './trpc'

type PoiType = RouterOutputs['poiType']['list'][number]

export function buildPoiTypeById(poiTypes: PoiType[] | undefined): Map<string, PoiType> {
	return new Map((poiTypes ?? []).map((poiType) => [poiType.id, poiType]))
}
