// « Ensuite : Citerne de Laval », « Puis 2 autres points » under the destination on
// Moi (maquette 12). Pure, read off the same `TourView` as the map's Tournée sheet.
import type { TourView } from './tour-view'

export interface TourNextLine {
	// Null when the phone does not know the POI (« POI inconnu »).
	name: string | null
	// Planned points after `name`: no second line when 0.
	moreCount: number
}

// Shown while a Tournée runs and a planned point waits after the destination, including once
// the destination is reached. No Tournée, its last leg, or a finished one: no line.
export function describeTourNext(view: TourView): TourNextLine | null {
	if (view.phase !== 'enRoute' && view.phase !== 'canAdvance') return null
	const planned = view.items.filter((item) => item.stopId !== null)
	const [first] = planned
	if (!first) return null
	return { name: first.name, moreCount: planned.length - 1 }
}
