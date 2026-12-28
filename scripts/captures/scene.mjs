// La scène à jouer : SCENE=trail (par défaut) ou SCENE=massif. Le contenu est dans scenes/.
export const SCENE = process.env.SCENE ?? 'trail'
export const ETAT = new URL(`./etat-${SCENE}.json`, import.meta.url)
export const {
	OPERATION, PASSWORD, DOMAIN, ORGS, DESK, PEOPLE, PERIMETER, ACTIVE, CREATED_DAYS, RESPONDERS, LAYERS, ASSET_TYPES, POI_TYPES, ZONE_TYPES,
	POIS, POI_AGO, ZONES, TEAMS, ASSETS, DISPATCHES, TOURS, ARRIVED, SOLO, MESSAGES, LOG, VIEWS, STYLE, THREAD, ALERT,
} = await import(`./scenes/${SCENE}.mjs`)
