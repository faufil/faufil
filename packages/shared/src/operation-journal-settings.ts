// The settings half of an `operation.update` Journal entry, one line per
// changed setting, in the order the coordinator reads them. Split out of
// operation-journal.ts to keep each function under the cognitive complexity limit.
// Hardcoded French, like every server-written Journal description.
import type {
	OperationJournalChanges,
	OperationJournalExisting,
	OperationJournalPerimeter,
} from './operation-journal'

const OPERATION_TOGGLE_LABELS = {
	selfServiceAssetChangeEnabled: 'Changement de moyen en libre-service',
	fieldRepliesEnabled: 'Réponses du terrain',
	sosEnabled: 'Bouton SOS',
	soloOutingEnabled: 'Sortie en solo',
	soloNoMovementEnabled: "Détection d'immobilité",
	fieldPoiCreationEnabled: 'Création de POI par le terrain',
	fieldPoiSelfAssignmentEnabled: 'Auto-assignation à un POI par le terrain',
	fieldTourReorderEnabled: 'Réordonnancement de la Tournée par le terrain',
	tourAutoAdvanceEnabled: 'Passage seul au POI suivant',
} as const

const OPERATION_MINUTES_LABELS = {
	soloCheckInIntervalMinutes: 'Intervalle de Check-in',
	soloGraceMinutes: "Délai de grâce avant l'Alerte",
	soloSignalLostMinutes: 'Perte de signal',
	soloNoMovementMinutes: "Délai d'immobilité",
} as const

const OPERATION_VALUE_LABELS = {
	batteryLowThresholdPercent: { label: 'Seuil de batterie faible', unit: '%' },
	dangerousPoiAvoidanceRadiusMeters: { label: "Rayon d'évitement des POI dangereux", unit: 'm' },
} as const

function onOff(value: boolean): string {
	return value ? 'activé' : 'désactivé'
}

// One line per key of `labels` whose value changed, formatted by `format`.
function describeLabelled<K extends keyof OperationJournalChanges & keyof OperationJournalExisting>(
	labels: Record<K, unknown>,
	existing: OperationJournalExisting,
	changes: OperationJournalChanges,
	format: (
		key: K,
		before: OperationJournalExisting[K],
		after: OperationJournalExisting[K],
	) => string,
): string[] {
	const lines: string[] = []
	for (const key of Object.keys(labels) as K[]) {
		const after = changes[key] as OperationJournalExisting[K] | undefined
		if (after !== undefined && after !== existing[key])
			lines.push(format(key, existing[key], after))
	}
	return lines
}

function describePerimeterChange(
	existing: OperationJournalExisting,
	perimeter: OperationJournalPerimeter | null | undefined,
): string | null {
	if (perimeter === undefined) return null
	const hadPerimeter = existing.perimeterWest !== null
	if (perimeter === null) return hadPerimeter ? 'Périmètre : retiré.' : null
	const same =
		hadPerimeter &&
		existing.perimeterWest === perimeter.west &&
		existing.perimeterSouth === perimeter.south &&
		existing.perimeterEast === perimeter.east &&
		existing.perimeterNorth === perimeter.north
	return same ? null : `Périmètre : ${hadPerimeter ? 'modifié' : 'défini'}.`
}

export function describeOperationSettingsChanges(
	existing: OperationJournalExisting,
	changes: OperationJournalChanges,
	perimeter: OperationJournalPerimeter | null | undefined,
): string[] {
	const perimeterLine = describePerimeterChange(existing, perimeter)
	return [
		...describeLabelled({ name: 'Nom' }, existing, changes, (_, a, b) => `Nom : ${a} → ${b}.`),
		...describeLabelled(OPERATION_TOGGLE_LABELS, existing, changes, (key, a, b) => {
			return `${OPERATION_TOGGLE_LABELS[key]} : ${onOff(a)} → ${onOff(b)}.`
		}),
		...describeLabelled(OPERATION_MINUTES_LABELS, existing, changes, (key, a, b) => {
			return `${OPERATION_MINUTES_LABELS[key]} : ${a} min → ${b} min.`
		}),
		...describeLabelled(OPERATION_VALUE_LABELS, existing, changes, (key, a, b) => {
			const { label, unit } = OPERATION_VALUE_LABELS[key]
			return `${label} : ${a} ${unit} → ${b} ${unit}.`
		}),
		...(perimeterLine ? [perimeterLine] : []),
	]
}
