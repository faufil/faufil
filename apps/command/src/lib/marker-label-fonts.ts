import { useEffect, useState } from 'react'

import { documentFonts, isFontLoaded } from './font-loading'

// Polices des étiquettes de la carte, au format CSS shorthand de `measureLabelWidth`.
// Elles doivent suivre le rendu d'AssetMarkerView/PoiMarkerView (`text-xs`, en Lato) : un
// Moyen est en `font-semibold`, que Lato (ni 500 ni 600) affiche en 700 ; un POI en 400.
export const ASSET_LABEL_FONT = '700 12px "Lato", sans-serif'
export const POI_LABEL_FONT = '400 12px "Lato", sans-serif'

const LABEL_FONTS = [ASSET_LABEL_FONT, POI_LABEL_FONT]

/**
 * Vrai une fois Lato chargé pour les deux étiquettes. Une mesure faite avant serait celle
 * de la police de repli : le changement de valeur relance la mise en page des noms.
 */
export function useLabelFontsReady(): boolean {
	const [ready, setReady] = useState(() => LABEL_FONTS.every(isFontLoaded))
	useEffect(() => {
		const fonts = documentFonts()
		if (ready || !fonts) return
		let cancelled = false
		// Échec de chargement : on garde la police de repli, mesurée sans être mémorisée.
		Promise.all(LABEL_FONTS.map((font) => fonts.load(font))).then(
			() => {
				if (!cancelled) setReady(true)
			},
			() => {},
		)
		return () => {
			cancelled = true
		}
	}, [ready])
	return ready
}
