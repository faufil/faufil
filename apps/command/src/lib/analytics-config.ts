// Réglage de la mesure d'audience, lu dans `/config.js` comme l'adresse de
// l'API (runtime-config.ts). `docker/40-runtime-config.sh` l'écrit depuis
// FAUFIL_ANALYTICS_URL / FAUFIL_ANALYTICS_SITE_ID.

import { type RuntimeConfig, nonEmpty, runtime } from './runtime-config'

declare module './runtime-config' {
	interface RuntimeConfig {
		analyticsUrl?: string
		analyticsSiteId?: string
	}
}

export interface AnalyticsConfig {
	url: string
	siteId: string
}

// Les deux valeurs ou rien : sans l'une d'elles, aucune mesure.
export function resolveAnalyticsConfig(
	config: RuntimeConfig | undefined,
): AnalyticsConfig | undefined {
	const url = nonEmpty(config?.analyticsUrl)
	const siteId = nonEmpty(config?.analyticsSiteId)
	return url && siteId ? { url, siteId } : undefined
}

export const ANALYTICS_CONFIG = resolveAnalyticsConfig(runtime)
