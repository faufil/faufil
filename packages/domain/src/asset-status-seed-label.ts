import type { AssetStatusCode } from './asset'

// The French wording the five statuses were first seeded with, before we
// made `label` a nullable override. Migration 0042 turned every row still carrying it
// back to `null` ("not customized"); a row that still carries it is read the same way,
// so it is translated on the device instead of showing French on an English phone. A
// status the Organization renamed to anything else keeps its name.
const SEED_LABELS: Record<AssetStatusCode, string> = {
	available: 'Disponible',
	en_route: 'En route',
	active: 'Actif',
	unavailable: 'Indisponible',
	out_of_service: 'Hors service',
}

export function isSeedStatusLabel(code: string | null, label: string): boolean {
	return code !== null && Object.hasOwn(SEED_LABELS, code) && SEED_LABELS[code as AssetStatusCode] === label
}
