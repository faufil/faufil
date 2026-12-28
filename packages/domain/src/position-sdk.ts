// Les conventions de câble du SDK de localisation (transistorsoft) traduites
// vers le vocabulaire domaine, écrites une seule fois.
//
// Deux endroits traduisent ces valeurs et doivent s'accorder : `toReading` de l'App
// Terrain (qui construit le `LocationReading` local pour la carte et la notification de
// mission) et l'ingestion `/api/v1/position` d'apps/api, qui reçoit le payload HTTP natif
// du SDK.
//
// Est la raison pour laquelle ces règles vivent ici plutôt que d'être redérivées à
// chaque appelant : la route native les avait réimplémentées à la main et s'était trompée
// sur les deux, écrivant `battery.level` en fraction 0.0–1.0 dans un champ que le domaine
// contractualise en entier 0–100 (`positionReportInputSchema`), et la sentinelle `-1` dans
// `heading`/`speed` au lieu de `null`.

// La sentinelle « valeur indisponible » du SDK, partagée par `coords.heading`,
// `coords.speed` et — sur iOS quand le suivi de batterie est coupé — `battery.level`.
//
// Le test porte sur « négatif » plutôt que sur l'égalité stricte à -1 : le SDK documente
// `-1`, et aucune de ces trois grandeurs (un cap en degrés, une vitesse en m/s, une
// fraction de batterie) n'est légitimement négative. Toute valeur négative est donc au
// mieux une sentinelle, au pire une donnée aberrante — dans les deux cas `null` est la
// lecture correcte.
export const SDK_UNAVAILABLE_SENTINEL = -1

// `heading` / `speed` : la sentinelle devient `null`, qui est ce que le domaine entend par
// « ce relevé ne porte pas cette grandeur » (`positionReportInputSchema` les déclare
// nullable pour exactement cette raison).
export function sdkSensorValueOrNull(value: number | null | undefined): number | null {
	if (value === null || value === undefined) return null
	return value < 0 ? null : value
}

// `battery.level` : le SDK émet une fraction `0.0`–`1.0` (`0.0` = vide, `1.0` = pleine),
// le domaine attend un pourcentage entier `0`–`100`. La conversion est donc un ×100
// arrondi, et non un passe-plat — c'est précisément ce qui avait manqué une fois.
//
// L'arrondi est délibéré : `positionReportInputSchema.batteryLevel` est `z.number().int()`,
// une fraction non arrondie y échouerait à la validation.
export function sdkBatteryLevelPercent(level: number | null | undefined): number | null {
	if (level === null || level === undefined) return null
	if (level < 0) return null
	return Math.round(level * 100)
}
