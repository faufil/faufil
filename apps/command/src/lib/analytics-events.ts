// La table unique des actions mesurées, et le modèle de route envoyé
// pour une page. Lue par le `MutationCache` de main.tsx et l'abonnement au routeur.

const MUTATION_ACTIONS: Record<string, string> = {
	'operation.create': 'operation_creee',
	'operationInvitation.create': 'participant_invite',
	'operationJoinLink.create': 'participant_invite',
	'asset.create': 'moyen_cree',
	'poiAssignment.assign': 'moyen_envoye',
	'poiAssignment.placeAndDispatch': 'moyen_envoye',
	'poi.create': 'point_cree',
	'zone.create': 'zone_creee',
	'message.send': 'message_envoye',
	'logEntry.exportEntries': 'export',
	'layer.export': 'export',
}

const OPERATION_STATUS_ACTIONS: Record<string, string> = {
	ACTIVE: 'operation_demarree',
	CLOSED: 'operation_cloturee',
}

// Actions qui ne passent pas par une mutation tRPC : déclarées ici pour que la liste
// reste en un seul endroit.
export const LOGIN_ACTION = 'connexion'
export const ORGANIZATION_CREATED_ACTION = 'organisation_creee'
export const OPERATION_EXPORT_ACTION = 'export'

// Une clé de mutation tRPC vaut `[['operation', 'update']]`.
function procedurePath(mutationKey: readonly unknown[] | undefined): string | undefined {
	const path = mutationKey?.[0]
	if (!Array.isArray(path) || !path.every((part) => typeof part === 'string')) return undefined
	return path.join('.')
}

// Seul `status` est lu dans les variables, pour `operation.update`.
export function actionForMutation(
	mutationKey: readonly unknown[] | undefined,
	variables: unknown,
): string | undefined {
	const path = procedurePath(mutationKey)
	if (!path) return undefined
	if (path === 'operation.update') {
		const status =
			typeof variables === 'object' && variables !== null && 'status' in variables
				? variables.status
				: undefined
		return typeof status === 'string' ? OPERATION_STATUS_ACTIONS[status] : undefined
	}
	return MUTATION_ACTIONS[path]
}

export const UNKNOWN_PAGE = '/inconnue'

interface RouteMatchLike {
	fullPath: string
	globalNotFound?: boolean
	status?: string
}

// Le modèle de la route affichée (`/operations/$operationId/messages`), jamais l'adresse
// réelle : certaines portent un secret (`/p/<id>#<secret>`, `/reset-password?token=`).
export function pageTemplate(matches: readonly RouteMatchLike[]): string {
	const leaf = matches.at(-1)
	if (
		!leaf ||
		matches.length < 2 ||
		matches.some((m) => m.globalNotFound || m.status === 'notFound')
	)
		return UNKNOWN_PAGE
	const path = leaf.fullPath
	return path.length > 1 ? path.replace(/\/+$/, '') : path
}
