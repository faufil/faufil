// Sentry pour le backend Hono. Même contrat que le mobile (apps/field/src/lib/
// monitoring.ts:18-20) : DSN absent ⇒ no-op total, ERROR MONITORING
// SEUL (aucun span/trace, aucun profil, aucun log envoyé), et RIEN de nominatif ne part.
//
// Deux différences assumées avec le mobile :
//   1. Le DSN serveur est un SECRET (palier managé — secret k8s `navis-secrets`, même
//      régime que la clé APNs) : jamais commité, jamais distribué à un client.
//      Le DSN mobile, lui, est une clé d'ingestion embarquable (elle n'accepte que des
//      événements, ne lit rien) — safe à committer. Ici on ne lit donc que `SENTRY_DSN` :
//      absent par défaut ⇒ Sentry no-ope. Palier auto-hébergé = opt-in : l'opérateur pose
//      son propre DSN s'il veut Sentry, sinon aucune donnée d'un déploiement self-hébergé
//      ne part vers un tiers.
//   2. Une erreur serveur porte potentiellement des données bien plus sensibles qu'un
//      crash mobile (corps de requête : lat/lon, contenu de messagerie, identifiants de
//      session dans le cookie). Le `beforeSend` ci-dessous est le point de passage UNIQUE
//      qui garantit qu'aucun de ces champs ne quitte le process — il tourne en dernier,
//      juste avant le transport, après tous les eventProcessors du SDK.

import { serverConfig } from '@faufil/domain'
import * as Sentry from '@sentry/hono/node'
import type { Breadcrumb, ErrorEvent } from '@sentry/node'
import type { TRPCError } from '@trpc/server'
import type { Hono } from 'hono'
import { captureBackgroundFailure } from './background-failure-monitoring'
import { scrubSqlValuesFromEvent } from './monitoring-sql-values'

// Lu une seule fois au chargement du module : le DSN est fixé pour la vie du process.
const SENTRY_DSN = serverConfig().sentryDsn

/**
 * Retire de l'URL sa chaîne de requête (`?...`) : une query peut porter du nominatif
 * (terme de recherche géocodé, coordonnées d'un appel ORS...). On conserve la méthode
 * et le CHEMIN — utiles au debug, non nominatifs — et on jette le reste.
 */
function stripQueryString(url: string): string {
	const q = url.indexOf('?')
	return q === -1 ? url : url.slice(0, q)
}

const BREADCRUMB_BODY_KEYS = new Set(['request_body', 'response_body', 'body'])

/**
 * Nettoie un fil d'Ariane (breadcrumb) : les requêtes HTTP sortantes (géocodeur, ORS)
 * portent leurs paramètres — donc potentiellement des coordonnées — dans l'URL, et un
 * SDK peut y attacher un corps de requête/réponse. On enlève la query de l'URL et tout
 * corps, en gardant « GET /... 500 » qui reste un contexte de debug non nominatif.
 */
function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb {
	if (!crumb.data) return crumb
	const data: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(crumb.data)) {
		if (BREADCRUMB_BODY_KEYS.has(key)) continue
		data[key] = key === 'url' && typeof value === 'string' ? stripQueryString(value) : value
	}
	return { ...crumb, data }
}

/**
 * Le point de passage UNIQUE qui garantit qu'aucun champ nominatif (position, e-mail,
 * nom, contenu de message, identifiant de session) ne parte vers Sentry. Exporté pour
 * être testé directement — l'exigence est une vérification sur un cas réel, pas
 * une relecture. Reprend le principe « identifiant interne et rien
 * d'autre », appliqué ici au périmètre plus large d'une erreur serveur.
 *
 * Retire structurellement — pas par heuristique sur des clés, qui écraserait aussi des
 * contextes légitimes comme `os.name` — les trois vecteurs concrets qu'attache le
 * middleware Hono (`normalizedRequest`) : en-têtes (cookie de session Better Auth +
 * `authorization`), cookies dérivés, et chaîne de requête ; plus tout corps de requête
 * qu'une future intégration viendrait à joindre (`request.data`). Messages d'erreur et
 * fils `console` : `scrubSqlValuesFromEvent` en retire les valeurs SQL.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
	const req = event.request
	if (req) {
		// Reconstruit la requête par la seule liste blanche : méthode + chemin. Tout le
		// reste (en-têtes, cookies, corps, chaîne de requête) est écarté par omission —
		// pas de clé résiduelle à `undefined`, pas d'opérateur `delete`.
		event.request = {
			method: req.method,
			url: typeof req.url === 'string' ? stripQueryString(req.url) : req.url,
		}
	}

	// On ne pose jamais `setUser` côté serveur aujourd'hui, mais si un identifiant
	// arrive un jour, on ne garde que l'id interne opaque — jamais e-mail/nom/IP.
	if (event.user) {
		event.user = event.user.id != null ? { id: event.user.id } : undefined
	}

	scrubSqlValuesFromEvent(event)
	if (event.breadcrumbs) {
		event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb)
	}

	return event
}

/**
 * Construit les options d'init. Exporté pour que ce choix soit VÉRIFIÉ dans la
 * config (« pas seulement supposée ») : error monitoring seul, aucun tracing/profiling/
 * log. On n'ajoute aucune intégration profiling ni log — elles sont désactivées par
 * défaut dans le SDK — et `tracesSampleRate: 0` garantit qu'aucune transaction ne part.
 */
export function buildMonitoringOptions(dsn: string): Parameters<typeof Sentry.init>[0] {
	return {
		dsn,
		environment: serverConfig().nodeEnv ?? 'production',
		// GIT_SHA est injecté par deploy.yml (voir index.ts /health) ; rattache chaque
		// événement à un build précis. Absent en local ⇒ `undefined`, sans effet.
		release: serverConfig().gitSha,
		// Error monitoring SEUL. Le projet Sentry a Logs/Tracing/
		// Profiling activés côté plateforme, mais le SDK ne doit RIEN leur envoyer tant
		// que ce n'est pas décidé séparément : pas de tracing (aucune transaction ne
		// part), pas d'intégration profiling ni logs (aucune ici, défaut off).
		tracesSampleRate: 0,
		// N'attache jamais l'IP ni d'autre PII « par défaut » du SDK.
		sendDefaultPii: false,
		// Le point de passage unique du scrubbing (voir scrubEvent).
		beforeSend: (event) => scrubEvent(event),
	}
}

// Initialise Sentry, tout en haut de `index.ts`, et renvoie le rapporteur des travaux en
// arrière-plan. Sans DSN ⇒ `null` et rien d'autre : même serveur qu'avant Sentry.
export function initMonitoring(): typeof captureBackgroundFailure | null {
	if (!SENTRY_DSN) return null
	Sentry.init(buildMonitoringOptions(SENTRY_DSN))
	return captureBackgroundFailure
}

/**
 * Branche la capture d'erreur sur les routes Hono NON-tRPC (uploads, waitlist, auth...).
 * Le middleware `sentry` capture toute exception qui remonte jusqu'au `context.error` de
 * Hono, avec `mechanism.handled=false`. À poser juste après la création de l'app, avant
 * les routes. No-op si Sentry n'est pas initialisé (pas de DSN).
 */
export function installHonoMonitoring<E extends Record<string, unknown>>(app: Hono<E>): void {
	if (!Sentry.getClient()) return
	app.use('*', Sentry.sentry(app))
}

/**
 * `onError` à passer à `trpcServer(...)` : les erreurs tRPC sont interceptées par
 * `fetchRequestHandler` et renvoyées en JSON — elles ne remontent donc JAMAIS jusqu'au
 * `context.error` de Hono, et le middleware ci-dessus ne les verrait pas. On ne remonte
 * QUE les fautes serveur (`INTERNAL_SERVER_ERROR` ⇒ HTTP 500) : les erreurs client
 * attendues (validation ⇒ BAD_REQUEST, auth ⇒ UNAUTHORIZED/FORBIDDEN, NOT_FOUND...) ne
 * sont pas des « erreurs serveur non gérées » et n'ont pas à alerter — même posture que
 * le `defaultShouldHandleError` du middleware Hono (il ignore les 3xx/4xx).
 *
 * On ne joint SURTOUT pas `input`/`ctx` à l'événement : ils portent l'entrée brute de la
 * procédure (lat/lon, contenu de message, e-mail). On capture l'erreur seule ; le SDK
 * suit sa chaîne `.cause`, et le `beforeSend` reste le garde-fou.
 */
export function trpcOnError(opts: { error: TRPCError }): void {
	if (!Sentry.getClient()) return
	if (opts.error.code !== 'INTERNAL_SERVER_ERROR') return
	Sentry.captureException(opts.error.cause ?? opts.error, {
		mechanism: { handled: false, type: 'auto.rpc.trpc' },
	})
}
