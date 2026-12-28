import type { RouteStep } from '@faufil/domain'

// ORS's maneuver `type` enum → an i18n key under `field.map.maneuver.*`.
// We localize from the numeric `type` rather than trusting ORS's own English
// `instruction` string: the self-hosted ORS carries no guaranteed language pack,
// and the app already owns fr/en copy that stays consistent with the rest of its
// UI, at the cost of mapping codes here. Values are ORS's stable
// step-type codes (https://github.com/GIScience/openrouteservice-docs).
const MANEUVER_I18N_KEY: Record<number, string> = {
	0: 'left',
	1: 'right',
	2: 'sharpLeft',
	3: 'sharpRight',
	4: 'slightLeft',
	5: 'slightRight',
	6: 'straight',
	7: 'roundaboutEnter',
	8: 'roundaboutExit',
	9: 'uturn',
	10: 'arrive',
	11: 'depart',
	12: 'keepLeft',
	13: 'keepRight',
}

// ORS's own "arrive" (10) — a destination, not a road — so appending "onto <road>"
// would read wrong ("Arrive onto Rue X"). Every other maneuver names the road it
// leads onto when ORS gave one.
const ARRIVE_TYPE = 10

// Builds the localized instruction for one step. Falls back to ORS's raw English
// `instruction` for a `type` this app doesn't recognize (forward-compat with any
// ORS enum addition), and to an empty string only if even that is absent — the
// caller treats "" as "nothing to show".
export function maneuverLabel(
	step: RouteStep,
	t: (key: string, options?: Record<string, string>) => string,
): string {
	const key = MANEUVER_I18N_KEY[step.type]
	if (!key) return step.instruction
	const verb = t(`field.map.maneuver.${key}`)
	if (step.name && step.type !== ARRIVE_TYPE) {
		return t('field.map.maneuver.withStreet', { maneuver: verb, name: step.name })
	}
	return verb
}
