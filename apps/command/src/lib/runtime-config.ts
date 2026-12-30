// L'adresse de l'API, le style de carte et le relief se lisent au chargement, pas au
// build : une même image sert plusieurs instances. Le conteneur écrit `/config.js` depuis les
// FAUFIL_* (docker/40-runtime-config.sh) ; `index.html` le charge avant le bundle. En `pnpm dev`,
// `public/config.js` est vide et les variables `VITE_*` restent la source.

export interface RuntimeConfig {
	apiUrl?: string
	mapStyleUrl?: string
	terrainUrl?: string
}

declare global {
	interface Window {
		__NAVIS_CONFIG__?: RuntimeConfig
	}
}

export function nonEmpty(value: string | undefined): string | undefined {
	const trimmed = value?.trim()
	return trimmed ? trimmed : undefined
}

export function resolveApiUrl(
	runtime: RuntimeConfig | undefined,
	buildTime: string | undefined,
): string {
	return nonEmpty(runtime?.apiUrl) ?? buildTime ?? ''
}

export function resolveMapStyleUrl(
	runtime: RuntimeConfig | undefined,
	buildTime: string | undefined,
): string | undefined {
	return nonEmpty(runtime?.mapStyleUrl) ?? nonEmpty(buildTime)
}

export const runtime = typeof window === 'undefined' ? undefined : window.__NAVIS_CONFIG__

export const API_URL = resolveApiUrl(runtime, import.meta.env.VITE_API_URL)
export const MAP_STYLE_URL = resolveMapStyleUrl(runtime, import.meta.env.VITE_MAP_STYLE_URL)
