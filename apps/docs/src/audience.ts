// Mesure d'audience de docs.faufil.org : une page vue par page ouverte, envoyée
// à notre Umami. Sans cookie ni script tiers. Rien ne part en développement, hors de
// docs.faufil.org, après un refus ou quand le navigateur demande à ne pas être suivi. Le texte
// montré aux lecteurs est dans la politique de confidentialité de faufil.org (#mesure-audience).

const ENDPOINT = 'https://stats.faufil.app/api/send'
const WEBSITE_ID = '3fc5a28a-a5c3-46f9-a331-8df4de86a032'
const HOSTNAME = 'docs.faufil.org'
// Même clé que faufil.org. Le stockage est propre à chaque site : un refus se fait sur chacun.
export const REFUSED_KEY = 'faufil-mesure-refusee'

export type MeasureContext = {
	production: boolean
	hostname: string
	doNotTrack: string | null
	storage: Storage | undefined
}

function browserStorage(): Storage | undefined {
	try {
		return window.localStorage
	} catch {
		return undefined
	}
}

function browserContext(): MeasureContext {
	return {
		production: process.env.NODE_ENV === 'production',
		hostname: window.location.hostname,
		doNotTrack: navigator.doNotTrack,
		storage: browserStorage(),
	}
}

export function isRefused(storage: Storage | undefined = browserStorage()): boolean {
	try {
		return storage?.getItem(REFUSED_KEY) != null
	} catch {
		return false
	}
}

/** Garde le choix ; un stockage bloqué le laisse tel quel, et le bouton ne change pas. */
export function setRefused(
	refused: boolean,
	storage: Storage | undefined = browserStorage(),
): void {
	try {
		if (refused) storage?.setItem(REFUSED_KEY, '1')
		else storage?.removeItem(REFUSED_KEY)
	} catch {
		// stockage bloqué
	}
}

/** Le domaine d'où vient le lecteur, ou rien s'il vient du site lui-même. */
export function externalReferrer(referrer: string): string | undefined {
	try {
		const { origin, hostname } = new URL(referrer)
		return hostname === HOSTNAME ? undefined : origin
	} catch {
		return undefined
	}
}

/** Une page vue par adresse ouverte : un changement d'ancre ou de paramètres ne compte pas. */
export function isNewPage(
	location: { pathname: string },
	previous: { pathname: string } | null | undefined,
): boolean {
	return previous == null || previous.pathname !== location.pathname
}

/**
 * `pathname` seul : ni paramètres, ni `#fragment`, ni titre de page. `/en/...` reste une
 * adresse à part. Une erreur d'envoi est ignorée, sans message ni nouvel essai.
 */
export function countPageView(
	pathname: string,
	referrer: string | undefined,
	context: MeasureContext = browserContext(),
): void {
	if (!context.production || context.hostname !== HOSTNAME) return
	if (context.doNotTrack === '1' || isRefused(context.storage)) return
	const payload = {
		website: WEBSITE_ID,
		hostname: HOSTNAME,
		url: pathname,
		...(referrer ? { referrer } : {}),
	}
	try {
		fetch(ENDPOINT, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ type: 'event', payload }),
			keepalive: true,
			credentials: 'omit',
		}).catch(() => {})
	} catch {
		// fetch absent ou bloqué
	}
}
