// Retire d'un événement d'erreur les valeurs de requête SQL qu'il cite, avant
// l'envoi à GlitchTip. Appelé par `scrubEvent` (monitoring.ts).
//
// Dans chaque `exception.values[].value` (la chaîne `cause` comprise) et dans
// `event.message`, on retire les valeurs d'une requête SQL échouée (tout ce qui suit
// `params:` d'un « Failed query: ») et la valeur citée par Postgres
// (`invalid input syntax for type …: "…"`). Les fils `console` perdent leurs arguments.
// Le reste d'un message en texte libre part tel quel : on n'interpole pas de donnée
// métier dans un message d'erreur côté serveur (`throw new Error(\`bad coords \${lat}\`)`).
// Les journaux du serveur gardent le détail complet, ils ne quittent pas l'instance.

import type { Breadcrumb, ErrorEvent } from '@sentry/node'

// Une `DrizzleQueryError` porte « Failed query: <sql>\nparams: <valeurs> » : les valeurs
// sont l'entrée de la procédure (e-mail, lat/lon, texte d'un message). On garde la
// requête, avec ses `$1`, `$2`, et on coupe tout ce qui suit `params:`, sauts de ligne
// compris (un paramètre peut en contenir).
const FAILED_QUERY_PARAMS = /(Failed query:[\s\S]*?params:)[\s\S]*/
// Postgres cite la valeur refusée : `invalid input syntax for type uuid: "…"`.
const PG_INVALID_INPUT_VALUE = /(invalid input syntax for type [^:]+: )"[\s\S]*"/
const FILTERED = '[Filtered]'

/** Retire d'un texte libre les valeurs de requête SQL qu'il peut citer. */
function scrubSqlValues(text: string): string {
	return text
		.replace(FAILED_QUERY_PARAMS, `$1 ${FILTERED}`)
		.replace(PG_INVALID_INPUT_VALUE, `$1"${FILTERED}"`)
}

/**
 * Un fil `console` (intégration Console du SDK) recopie les arguments d'un `console.*`,
 * joint à l'erreur suivante. `trpcErrorFormatter` y passe `{ message, cause }`, donc la
 * requête et ses valeurs. On ne garde que le premier argument s'il est une chaîne,
 * nettoyé, et jamais `data.arguments`.
 */
function scrubConsoleBreadcrumb(crumb: Breadcrumb): Breadcrumb {
	if (crumb.category !== 'console') return crumb
	const args = crumb.data?.arguments
	const first: unknown = Array.isArray(args) ? args[0] : undefined
	const { arguments: _dropped, ...data } = crumb.data ?? {}
	return {
		...crumb,
		message: typeof first === 'string' ? scrubSqlValues(first) : undefined,
		data,
	}
}

/** Nettoie en place les messages d'erreur et les fils `console` de l'événement. */
export function scrubSqlValuesFromEvent(event: ErrorEvent): void {
	for (const exception of event.exception?.values ?? []) {
		if (exception.value) exception.value = scrubSqlValues(exception.value)
	}
	if (typeof event.message === 'string') event.message = scrubSqlValues(event.message)
	if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubConsoleBreadcrumb)
}
