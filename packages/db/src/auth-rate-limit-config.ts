import { serverConfig } from '@faufil/domain'

// Better Auth's rate limiter defaults to `enabled: isProduction` whenever
// this key is absent entirely, which auth.ts left it until now: correct by
// accident in the Docker image (`NODE_ENV=production`), but invisible from that
// file, undocumented, and impossible to tune per deployment. `undefined` below
// still defers to that same isProduction fallback when the operator hasn't set
// AUTH_RATE_LIMIT_ENABLED — self-hosted deployments started with
// NODE_ENV=production keep the safe default with zero configuration, and the test
// suite (NODE_ENV=test) stays exactly as untouched as before unless a test
// explicitly opts in by setting the env var before importing this module.
export const AUTH_RATE_LIMIT_RULE = {
	window: serverConfig().authRateLimit.windowSeconds,
	max: serverConfig().authRateLimit.maxRequests,
}

export function reportMagicLinkEmailFailure(error: unknown): void {
	console.error('[auth] magic link email failed', error)
}
