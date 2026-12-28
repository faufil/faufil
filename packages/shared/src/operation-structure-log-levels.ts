import type { LogEntryEventCode, LogEntryLevel } from '@faufil/domain'

// The Journal level of the Operation's own structure (an Équipe, a Balise, a
// Source raster, the three Type catalogs): routine set-up, deletions included, same
// rung as LAYER_CREATED. Spread into `LOG_EVENT_CODE_LEVEL` (log-levels.ts).
export const STRUCTURE_EVENT_LEVEL = {
	TEAM_CREATED: '1',
	TEAM_RENAMED: '1',
	TEAM_DELETED: '1',
	TRACKER_CREATED: '1',
	TRACKER_DELETED: '1',
	MAP_LAYER_CREATED: '1',
	MAP_LAYER_UPDATED: '1',
	MAP_LAYER_DELETED: '1',
	POI_TYPE_CREATED: '1',
	POI_TYPE_UPDATED: '1',
	POI_TYPE_DELETED: '1',
	ZONE_TYPE_CREATED: '1',
	ZONE_TYPE_UPDATED: '1',
	ZONE_TYPE_DELETED: '1',
	ASSET_TYPE_CREATED: '1',
	ASSET_TYPE_UPDATED: '1',
	ASSET_TYPE_DELETED: '1',
} as const satisfies Partial<Record<LogEntryEventCode, LogEntryLevel>>
