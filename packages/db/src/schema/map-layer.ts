// Calques de référence join the
// Template→copy pattern shared with Asset/POI/Zone Type (CONTEXT.md, "Type
// inheritance"): `mapLayerTemplates` is the Organization-scoped catalog,
// `mapLayers` is copied once into each Operation at creation (operation.ts)
// and independent from then on in both directions — editing/deleting a
// Template never touches an Operation already created, and editing/deleting
// an Operation's copy never touches the Template. `sortOrder` becomes
// `position` at both tiers to join the Type catalogs' ordering convention: the "this table
// isn't part of the pattern" reasoning that justified the old name no longer
// holds.

import {
	bigint,
	boolean,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uuid,
} from 'drizzle-orm/pg-core'

import { mapLayerKindEnum } from './enums'
import { layers } from './layer'
import { operations, organizations } from './organization'

// Organization-level catalog (Paramètres d'Organisation › Calques). Managed
// Admin-only, narrower than the
// Editor-inclusive gate the Type templates use, since a calque's URL template
// is server-trusted input the browser fetches directly, a different trust
// surface than a Type's name/icon/color.
export const mapLayerTemplates = pgTable(
	'map_layer_templates',
	{
		id: uuid('id').primaryKey(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		// Short provider label shown beside the name in the map control ("IGN",
		// "Etalab", "Pompiers du Val") — distinct from `attribution`'s full legal text.
		sourceLabel: text('source_label').notNull(),
		// XYZ/WMTS raster tile template. Must contain {z}/{x}/{y} — validated at
		// the domain layer (createMapLayerTemplateInputSchema/update…), never
		// here (no tile data or URL shape is the server's concern
		// beyond storing what an Admin typed).
		urlTemplate: text('url_template').notNull(),
		attribution: text('attribution').notNull(),
		// Image (PNG/JPEG/SVG) explaining the layer's colors, null when
		// the source publishes none. https only, validated at the domain layer;
		// Admin-only like `urlTemplate`, since the browser fetches it directly.
		legendUrl: text('legend_url'),
		// 10-100, enforced at the domain layer.
		defaultOpacity: integer('default_opacity').notNull().default(100),
		// Explicit catalog order, part of the two-tier snapshot
		// like the three Type catalogs: copied Template→copy at
		// Operation creation, renumbered densely, then independent. Renamed from
		// `sortOrder` now that this table has joined the pattern the old name
		// deliberately opted out of.
		position: integer('position').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('map_layer_templates_organization_id_idx').on(table.organizationId)],
)

// Operation-scoped copy of an Organization's mapLayerTemplates, copied once at
// Operation creation (operation.ts) — same template/copy relationship as
// assetTypes/poiTypes/zoneTypes (CONTEXT.md, "Type inheritance"). Independent
// from the Template from the moment it's copied: editing/deleting one side
// never touches the other, no "inherits from" sentinel. This is what the
// map's Calques control and `mapLayer.list` actually read — never
// `mapLayerTemplates` directly.
export const mapLayers = pgTable(
	'map_layers',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sourceLabel: text('source_label').notNull(),
		urlTemplate: text('url_template').notNull(),
		attribution: text('attribution').notNull(),
		// Copied from the Template like the other fields.
		legendUrl: text('legend_url'),
		defaultOpacity: integer('default_opacity').notNull().default(100),
		// The Operation's own copy of the catalog order,
		// snapshotted from the Template at creation and independent thereafter.
		position: integer('position').notNull().default(0),
		// A Source raster now lives in the Calque tree: the
		// parent Calque (null = root, where every pre-existing row stays), the
		// shared default display, and what the row is. An `image` row (Image
		// calée) carries a stored-file reference and its four WGS84 corners
		// instead of a tile template; its `urlTemplate` is then unused.
		layerId: uuid('layer_id').references(() => layers.id, { onDelete: 'cascade' }),
		defaultVisible: boolean('default_visible').notNull().default(true),
		kind: mapLayerKindEnum('kind').notNull().default('tiles'),
		imageFileRef: text('image_file_ref'),
		imageCorners: jsonb('image_corners').$type<[number, number][]>(),
		// Bytes of the stored image file, summed by the storage gauge. Filled at upload;
		// images placed before the column are filled at API startup (0 until then).
		imageSizeBytes: bigint('image_size_bytes', { mode: 'number' }).notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// `mapLayer.list` (map's Calques control, every workspace mount) filters on
	// `operationId` alone; same unindexed-FK gap `poiTypes`/`zoneTypes` already
	// guard against — index it from the start rather than waiting for
	// the same flake investigation to rediscover it here.
	(table) => [
		index('map_layers_operation_id_idx').on(table.operationId),
		index('map_layers_layer_id_idx').on(table.layerId),
	],
)
