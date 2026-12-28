// Mesure d'audience de l'App Coordination vers l'Umami de Faufil.
// Un seul `fetch`, sans script tiers. Ce qui part est fermé : le modèle de route (jamais
// l'adresse réelle), le nom d'une action, et le domaine d'origine à la première page.
// Rien ne désigne une personne, une Organisation ou une Opération.

import { ANALYTICS_CONFIG, type AnalyticsConfig } from './analytics-config'

export const ANALYTICS_OPT_OUT_KEY = 'faufil-mesure-refusee'

export interface AnalyticsPayload {
	website: string
	hostname: string
	url: string
	referrer?: string
	name?: string
}

export interface AnalyticsEnv {
	config: AnalyticsConfig | undefined
	fetch: typeof fetch
	storage: () => Storage | undefined
	doNotTrack: () => boolean
	hostname: () => string
	referrer: () => string
}

// Le site d'origine réduit à son domaine, et rien s'il vient du site lui-même.
export function externalReferrer(referrer: string, hostname: string): string | undefined {
	try {
		const url = new URL(referrer)
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
		return url.hostname === hostname ? undefined : url.origin
	} catch {
		return undefined
	}
}

export function createAnalytics(env: AnalyticsEnv) {
	let currentPage: string | undefined
	let currentPathname: string | undefined
	let firstPageSent = false
	// Tient le refus pour la page ouverte quand le navigateur bloque le stockage.
	let optedOutHere = false

	function readOptOut(): boolean {
		if (optedOutHere) return true
		try {
			return env.storage()?.getItem(ANALYTICS_OPT_OUT_KEY) === '1'
		} catch {
			return false
		}
	}

	function active(): AnalyticsConfig | undefined {
		if (!env.config || env.doNotTrack() || readOptOut()) return undefined
		return env.config
	}

	function send(config: AnalyticsConfig, payload: AnalyticsPayload) {
		try {
			void env
				.fetch(`${config.url.replace(/\/+$/, '')}/api/send`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ type: 'event', payload }),
					keepalive: true,
					credentials: 'omit',
				})
				.catch(() => undefined)
		} catch {
			// Une mesure qui échoue ne dit rien et ne réessaie pas.
		}
	}

	function base(config: AnalyticsConfig, url: string): AnalyticsPayload {
		return { website: config.siteId, hostname: env.hostname(), url }
	}

	return {
		configured: env.config !== undefined,
		isOptedOut: readOptOut,
		setOptedOut(optedOut: boolean) {
			optedOutHere = optedOut
			try {
				const storage = env.storage()
				if (optedOut) storage?.setItem(ANALYTICS_OPT_OUT_KEY, '1')
				else storage?.removeItem(ANALYTICS_OPT_OUT_KEY)
			} catch {
				// Stockage bloqué : le refus tient jusqu'au rechargement.
			}
		},
		// `pathname` sert seulement à reconnaître la même page : un déplacement de carte
		// change les paramètres de l'adresse, pas son chemin, et ne compte pas.
		trackPage(template: string, pathname: string) {
			if (pathname === currentPathname) return
			currentPathname = pathname
			currentPage = template
			const config = active()
			if (!config) return
			const payload = base(config, template)
			if (!firstPageSent) {
				const referrer = externalReferrer(env.referrer(), env.hostname())
				if (referrer) payload.referrer = referrer
			}
			firstPageSent = true
			send(config, payload)
		},
		trackAction(name: string) {
			const config = active()
			if (!config || !currentPage) return
			send(config, { ...base(config, currentPage), name })
		},
	}
}

export type Analytics = ReturnType<typeof createAnalytics>

function browserEnv(): AnalyticsEnv {
	return {
		config: ANALYTICS_CONFIG,
		fetch: (...args) => fetch(...args),
		storage: () => window.localStorage,
		doNotTrack: () =>
			navigator.doNotTrack === '1' || (window as { doNotTrack?: string }).doNotTrack === '1',
		hostname: () => window.location.hostname,
		referrer: () => document.referrer,
	}
}

export const analytics = createAnalytics(browserEnv())
