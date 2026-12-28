import { isFontLoaded } from './font-loading'

// Largeur de rendu d'un nom, mesurée une fois par chaîne via un canvas hors écran (même
// police que l'étiquette) puis mémorisée : la mise en page tourne à chaque re-projection,
// et mesurer dans le DOM y ferait un reflow par marqueur. Hors navigateur (tests, SSR) ou si
// le canvas 2D est indisponible, on retombe sur une estimation par largeur moyenne de glyphe
// — la déconfliction reste approximative par nature, elle n'a pas besoin d'être exacte.
const measureCache = new Map<string, number>()
let measureContext: CanvasRenderingContext2D | null | undefined

const FALLBACK_CHAR_WIDTH_PX = 6.6

function getMeasureContext(font: string): CanvasRenderingContext2D | null {
	if (measureContext === undefined) {
		measureContext =
			typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
	}
	if (measureContext) measureContext.font = font
	return measureContext
}

/**
 * Largeur px du texte d'une étiquette, `font` au format CSS shorthand (ex. `12px Lato`).
 * `paddingX` ajoute le padding horizontal total de la boîte.
 */
export function measureLabelWidth(text: string, font: string, paddingX: number): number {
	const cacheKey = `${font}|${text}`
	const cached = measureCache.get(cacheKey)
	if (cached !== undefined) return cached + paddingX

	const context = getMeasureContext(font)
	const measured = context?.measureText(text).width ?? 0
	// jsdom renvoie 0 pour toute chaîne : traité comme « pas de mesure disponible ».
	const width = measured > 0 ? measured : text.length * FALLBACK_CHAR_WIDTH_PX
	// Une largeur mesurée avec la police de repli ne reste pas en cache, sinon les
	// étiquettes se chevauchent pour toute la session une fois la vraie police arrivée.
	if (isFontLoaded(font)) measureCache.set(cacheKey, width)
	return width + paddingX
}
