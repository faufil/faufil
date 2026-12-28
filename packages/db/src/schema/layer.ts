import type { LayerFeatureGeometry, LayerStyleRules, NumberStepsSummary } from '@faufil/domain'
import {
	type AnyPgColumn,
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

import { users } from '../auth-schema'
import { operations } from './organization'

// The Calque: a nestable folder of an Operation's layer
// tree. Holds Objets de calque (`layerFeatures`), sub-Calques and Sources
// raster (`mapLayers.layerId`), at any depth. A cycle is refused by the
// domain (`wouldCreateLayerCycle`), not by a constraint. Style columns are
// null = inherited from the parent Calque (default style at the root).
export const layers = pgTable(
	'layers',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// Null = root. Deleting a Calque takes its whole subtree with it.
		parentLayerId: uuid('parent_layer_id').references((): AnyPgColumn => layers.id, {
			onDelete: 'cascade',
		}),
		name: text('name').notNull(),
		// Rank among the sibling Calques, dense 0..n-1.
		position: integer('position').notNull().default(0),
		color: text('color'),
		strokeWidth: integer('stroke_width'),
		fillOpacity: integer('fill_opacity'),
		// One key per property set by attribute; null = all inherited.
		styleRules: jsonb('style_rules').$type<LayerStyleRules>(),
		// The shared default display, set by Admin/Éditeur; each
		// workstation may override it locally.
		defaultVisible: boolean('default_visible').notNull().default(true),
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null',
		}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index('layers_operation_id_idx').on(table.operationId),
		index('layers_parent_layer_id_idx').on(table.parentLayerId),
	],
)

// /§8 — an Objet de calque: a point, line or polygon drawn
// or imported in a Calque. Neither a POI nor a Zone (no Dépêche, no route, no
// avoidance); converted into one on demand. `operationId` is denormalised from
// the Calque so the tree reads and the realtime fan-out filter on it alone.
export const layerFeatures = pgTable(
	'layer_features',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		layerId: uuid('layer_id')
			.notNull()
			.references(() => layers.id, { onDelete: 'cascade' }),
		// GeoJSON Point / LineString / Polygon, same jsonb precedent as
		// `zones.geometry`; validated at the domain layer.
		geometry: jsonb('geometry').notNull().$type<LayerFeatureGeometry>(),
		name: text('name').notNull().default(''),
		description: text('description').notNull().default(''),
		// Free key → text value attributes.
		properties: jsonb('properties').notNull().$type<Record<string, string>>().default({}),
		// Style overrides, null = inherited from the Calque.
		color: text('color'),
		strokeWidth: integer('stroke_width'),
		fillOpacity: integer('fill_opacity'),
		position: integer('position').notNull().default(0),
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null',
		}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index('layer_features_operation_id_idx').on(table.operationId),
		index('layer_features_layer_id_idx').on(table.layerId),
	],
)

// A Calque lié: a Calque whose data is a PMTiles file on the
// server's disk (next to the uploads) rather than rows in
// `layer_features`. One row per linked Calque; the Calque itself stays in `layers`.
// `status` is what the App PC reads while a conversion runs or after it failed;
// the previous file keeps being served until a refresh succeeds.
export const layerLinks = pgTable(
	'layer_links',
	{
		layerId: uuid('layer_id')
			.primaryKey()
			.references(() => layers.id, { onDelete: 'cascade' }),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// 'file' (an upload, refreshed by dropping a new one) or 'url'.
		sourceKind: text('source_kind').notNull().$type<'file' | 'url'>(),
		sourceFormat: text('source_format').notNull(),
		sourceUrl: text('source_url'),
		// Format-specific inputs kept to replay the conversion (WFS typeName, Overpass query).
		sourceOptions: jsonb('source_options').notNull().$type<Record<string, string>>().default({}),
		originalName: text('original_name').notNull().default(''),
		// File name inside the server's layers directory; null until the first conversion ends.
		fileRef: text('file_ref'),
		sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
		featureCount: integer('feature_count').notNull().default(0),
		perimeterOnly: boolean('perimeter_only').notNull().default(false),
		// equal-count steps of each number attribute, for 2 to 9 steps,
		// computed at conversion and on « Actualiser ». Null for a link converted
		// before: its number attributes offer the gradient only, until refreshed.
		numberSteps: jsonb('number_steps').$type<NumberStepsSummary>(),
		status: text('status').notNull().$type<'running' | 'ready' | 'failed'>(),
		errorMessage: text('error_message'),
		refreshedAt: timestamp('refreshed_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('layer_links_operation_id_idx').on(table.operationId)],
)
