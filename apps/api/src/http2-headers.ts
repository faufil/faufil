// HTTP/2 interdit les en-têtes spécifiques à HTTP/1 (RFC 9113 §8.2.2), et Node
// applique l'interdiction en levant `ERR_HTTP2_INVALID_CONNECTION_HEADERS` depuis
// `Http2ServerResponse.writeHead`.
//
// Or tRPC v11 pose `transfer-encoding: chunked` sur la réponse de tout appel dont la
// requête porte `accept: application/jsonl` (`resolveResponse`, branche jsonl), c'est-à-dire
// sur CHAQUE appel de l'App PC : `httpBatchStreamLink` (apps/command/src/lib/trpc.ts),
// retenu précisément pour ne pas tamponner la réponse. Le jet remonte jusqu'au
// gestionnaire d'erreur de @hono/node-server, qui tente un 500 et relève la même erreur au
// même endroit : le process meurt. Sans ce filtre, activer le HTTPS local tue
// donc l'API au premier appel de l'App PC — l'exact inverse du but recherché.
// (La production n'était pas concernée : Traefik termine le TLS et parle en clair au
// service `api`, infra/k8s/ingress.yaml, et aucun `API_TLS_*` n'y est défini.)
//
// Retirer l'en-tête ne perd rien : le découpage en trames appartient à la couche transport,
// HTTP/2 le fait nativement, et en HTTP/1.1 Node réémet lui-même son `Transfer-Encoding:
// chunked` dès qu'aucun `Content-Length` n'est connu.
//
// Conditionné à l'HTTP/2 RÉEL plutôt qu'à la présence des certificats, et c'est
// load-bearing : en HTTP/1.1, @hono/node-server lit cet en-tête pour décider de NE PAS
// pré-lire le corps avant d'écrire les en-têtes (son `resHeaderRecord['transfer-encoding']
// !== 'chunked'`). Le retirer là-bas ferait retomber les réponses streamées dans le chemin
// tamponné, soit exactement une régression déjà corrigée une fois.
import type { MiddlewareHandler } from 'hono'

// `serve()` passe la requête Node brute dans `c.env` ; `httpVersionMajor` vaut 2 sur un
// `Http2ServerRequest`. Typé localement plutôt qu'importé : c'est le seul endroit de l'API
// qui a besoin de regarder sous la couche fetch, et un `Env` générique sur toute l'app pour
// deux propriétés serait une contagion disproportionnée.
type NodeServerEnv = { incoming?: { httpVersionMajor?: number } } | undefined

export function isHttp2Request(env: unknown): boolean {
	return (env as NodeServerEnv)?.incoming?.httpVersionMajor === 2
}

export function stripHttp1OnlyHeaders(): MiddlewareHandler {
	return async (c, next) => {
		await next()
		if (isHttp2Request(c.env)) c.res.headers.delete('transfer-encoding')
	}
}
