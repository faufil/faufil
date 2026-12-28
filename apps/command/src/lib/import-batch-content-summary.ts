// Design 3a's "214 points · 12 zones" — each count pluralized on its own
// (i18next can't pluralize two independent numbers in a single key), and a
// zero count omitted entirely rather than printed ("38 points", never "38
// points · 0 zones") — same precedent as `formatLayerKind(t, …)` in
// layers-panel.tsx for taking `t` directly rather than wrapping useTranslation.
export function formatImportBatchContentSummary(
	t: (key: string, options?: Record<string, unknown>) => string,
	poiCount: number,
	zoneCount: number,
): string {
	const parts: string[] = []
	if (poiCount > 0) parts.push(t('workspace.imports.pointsCount', { count: poiCount }))
	if (zoneCount > 0) parts.push(t('workspace.imports.zonesCount', { count: zoneCount }))
	return parts.join(' · ')
}
