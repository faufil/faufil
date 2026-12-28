// MissionBanner's status line reflects a POI Assignment's own
// acknowledged/arrived lifecycle, not a static "Destination" label: not yet
// accepted → unchanged; accepted, not yet arrived → "En route"; arrived →
// "Arrivé" (which supersedes "En route" once both are set). Shared by
// MapScreen and AssetScreen, which both pass this to their own MissionBanner
// instance — a pure function, independent of React, so this rule can't drift
// between the two screens.
export function resolveDestinationEyebrow(
	t: (key: string) => string,
	destination: { acknowledgedAt: string | null; arrivedAt: string | null },
): string {
	if (destination.arrivedAt) return t('field.destination.arrived')
	if (destination.acknowledgedAt) return t('field.destination.onTheWay')
	return t('field.destination.title')
}
