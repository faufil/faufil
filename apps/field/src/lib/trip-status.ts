import { resolveDestinationEyebrow } from './destination-status'

// « En route · 1,2 km · 4 min »: the parts that are known, in order.
export function joinStatusParts(parts: (string | null | undefined)[]): string {
	return parts.filter((part): part is string => part != null && part !== '').join(' · ')
}

// The caller's trip as a POI sheet shows it: its POI, and « En route · 1,2 km · 4 min ».
export function describeTrip(
	t: (key: string) => string,
	destination:
		| { poiName: string; acknowledgedAt: string | null; arrivedAt: string | null }
		| null
		| undefined,
	distanceLabel: string | null,
	etaLabel: string | null,
): { poiName: string; status: string } | null {
	if (!destination) return null
	const eyebrow = resolveDestinationEyebrow(t, destination)
	return {
		poiName: destination.poiName,
		status: joinStatusParts([eyebrow, distanceLabel, etaLabel]),
	}
}
