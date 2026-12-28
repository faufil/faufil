// « Plan IGN » is the IGN vector plan (contour lines, trails), our
// copy served by the active server's API. Two variants of the same style: online,
// the source goes to zoom 18; `offline` caps it at zoom 14, the zoom a Carte hors ligne
// packs, so MapLibre over-zooms the packed tiles instead of asking for missing ones.
export function ignPlanStyleUrl(apiUrl: string, variant: 'online' | 'offline' = 'online'): string {
	const file = variant === 'offline' ? 'ign-plan-offline.json' : 'ign-plan.json'
	return `${apiUrl}/map-styles/${file}`
}
