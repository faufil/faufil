// The Journal codes of the Operation's own structure: an Équipe, a Balise, a
// Source raster (Source) and the three Type catalogs. Spread into
// `logEntryTargetTypeSchema` and `logEntryEventCodeSchema` (log-entry.ts).
// A reorder writes nothing; a Balise entry never carries its secret.

export const STRUCTURE_TARGET_TYPES = [
	'team',
	'tracker',
	'poiType',
	'zoneType',
	'assetType',
] as const

export const STRUCTURE_EVENT_CODES = [
	'TEAM_CREATED',
	'TEAM_RENAMED',
	'TEAM_DELETED',
	'TRACKER_CREATED',
	'TRACKER_DELETED',
	'MAP_LAYER_CREATED',
	'MAP_LAYER_UPDATED',
	'MAP_LAYER_DELETED',
	'POI_TYPE_CREATED',
	'POI_TYPE_UPDATED',
	'POI_TYPE_DELETED',
	'ZONE_TYPE_CREATED',
	'ZONE_TYPE_UPDATED',
	'ZONE_TYPE_DELETED',
	'ASSET_TYPE_CREATED',
	'ASSET_TYPE_UPDATED',
	'ASSET_TYPE_DELETED',
] as const
