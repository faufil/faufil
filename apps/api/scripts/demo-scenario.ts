// Le décor de `seed-demo-operation.ts` (Opération, calques, catalogues, Zones,
// POI, Équipes, Moyens, lots d'import) vit désormais en YAML sous docs/scenarios/,
// à côté de sa prose, plutôt qu'en constantes TypeScript dans le script. Ce fichier
// porte le schéma et le chargement — déterministe et testable sans réseau ni fichier
// (voir `parseDemoScenario`), comme `fake-positions-driver.ts` sépare déjà le calcul du
// transport pour `fake-positions.ts`.
//
// Validé avant tout appel réseau : un scénario à moitié
// semé laisse une Opération bancale à nettoyer à la main, pire qu'un scénario non semé.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
	iconNameSchema,
	isValidMapLayerUrlTemplate,
	mapLayerOpacitySchema,
	operationTypeSchema,
	zoneKindSchema,
	zoneStrokeStyleSchema,
} from '@faufil/domain'
import { parse as parseYaml } from 'yaml'
import { z } from 'zod'

// This file lives at apps/api/scripts/ — three levels under the repo root.
// Resolved from import.meta.url rather than process.cwd() because the script is
// invoked via `pnpm --filter @faufil/api seed:demo`, whose cwd is apps/api
// regardless of where the caller's shell sits.
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '../../../..')
export const SCENARIOS_DIR = path.join(REPO_ROOT, 'docs', 'scenarios')

export class DemoScenarioError extends Error {}

// GeoJSON's own rule for a ring (first point === last point) — checked here rather
// than left to the server, since packages/domain's `zoneGeometrySchema` deliberately
// only checks point count/shape (see its own comment), and a ring an author forgot to
// close is a scenario-authoring mistake, not a domain question.
function isClosedRing(ring: ReadonlyArray<[number, number]>): boolean {
	const first = ring[0]
	const last = ring[ring.length - 1]
	return first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1]
}

const ringSchema = z
	.array(z.tuple([z.number(), z.number()]))
	.min(4)
	.refine(isClosedRing, {
		message: 'ring is not closed — its first point must equal its last point',
	})

const layerSchema = z.object({
	name: z.string().min(1),
	sourceLabel: z.string().min(1),
	// Reuses the domain's own template validator rather than re-deriving the
	// {z}/{x}/{y} rule here.
	urlTemplate: z.string().min(1).refine(isValidMapLayerUrlTemplate, {
		message: 'urlTemplate must be an https:// URL containing {z}, {x} and {y}',
	}),
	attribution: z.string().min(1),
	defaultOpacity: mapLayerOpacitySchema,
})

const poiTypeSchema = z.object({
	key: z.string().min(1),
	name: z.string().min(1),
	icon: iconNameSchema,
	color: z.string().min(1),
	// Omitted rather than defaulted here: the server has its own default,
	// and a scenario that never mentions it shouldn't silently pin one.
	dangerous: z.boolean().optional(),
})

const zoneTypeSchema = z.object({
	key: z.string().min(1),
	name: z.string().min(1),
	strokeColor: z.string().min(1),
	strokeStyle: zoneStrokeStyleSchema.default('solid'),
	strokeWidth: z.number().int().positive().default(2),
	fillColor: z.string().min(1).optional(),
	defaultKind: zoneKindSchema,
})

const zoneSchema = z.object({
	name: z.string().min(1),
	type: z.string().min(1),
	ring: ringSchema,
})

const poiSchema = z.object({
	name: z.string().min(1),
	type: z.string().min(1),
	lat: z.number(),
	lon: z.number(),
})

const importBatchPoiSchema = z.object({
	name: z.string().min(1),
	type: z.string().min(1),
	lat: z.number(),
	lon: z.number(),
})

const importBatchZoneSchema = z.object({
	name: z.string().min(1),
	ring: ringSchema,
})

const importBatchSchema = z
	.object({
		name: z.string().min(1),
		sourceFilename: z.string().min(1),
		format: z.enum(['geojson', 'kml']),
		pois: z.array(importBatchPoiSchema).default([]),
		zones: z.array(importBatchZoneSchema).default([]),
		zoneType: z.string().min(1).optional(),
	})
	.refine((batch) => batch.pois.length + batch.zones.length > 0, {
		message: 'an import batch must carry at least one feature (pois/zones)',
	})
	.refine((batch) => batch.zones.length === 0 || batch.zoneType !== undefined, {
		message: 'zoneType is required when the batch carries any zone',
	})

const crewSchema = z.object({
	name: z.string().min(1),
	team: z.string().min(1).nullable(),
})

const operationBlockSchema = z.object({
	name: z.string().min(1),
	type: operationTypeSchema,
	center: z.object({ lat: z.number(), lon: z.number() }),
	// tracker.spawnFakes' radius — scenarios vary widely in scale (a park vs. a
	// mountain massif), unlike the fixed 2500 of the old Wetlands-only script.
	crewSpawnRadiusMeters: z.number().positive().default(2500),
})

const demoScenarioShapeSchema = z.object({
	operation: operationBlockSchema,
	layers: z.array(layerSchema).default([]),
	poiTypes: z.array(poiTypeSchema).default([]),
	zoneTypes: z.array(zoneTypeSchema).default([]),
	zones: z.array(zoneSchema).default([]),
	pois: z.array(poiSchema).default([]),
	teams: z.array(z.string().min(1)).default([]),
	crews: z.array(crewSchema).default([]),
	importBatches: z.array(importBatchSchema).default([]),
})

// Cross-field references (a `pois[].type` naming a `poiTypes[].key` that doesn't
// exist, and so on) can't be caught by per-field schemas above — they need the whole
// parsed object. An unknown reference is a validation error naming the offending
// field, never a silent `undefined` reaching the API.
const demoScenarioSchema = demoScenarioShapeSchema.superRefine((scenario, ctx) => {
	const poiTypeKeys = new Set(scenario.poiTypes.map((type) => type.key))
	const zoneTypeKeys = new Set(scenario.zoneTypes.map((type) => type.key))
	const teamNames = new Set(scenario.teams)

	const checkPoiType = (type: string, path: (string | number)[]) => {
		if (!poiTypeKeys.has(type)) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path,
				message: `references undeclared POI type "${type}"`,
			})
		}
	}
	const checkZoneType = (type: string, path: (string | number)[]) => {
		if (!zoneTypeKeys.has(type)) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path,
				message: `references undeclared zone type "${type}"`,
			})
		}
	}

	scenario.zones.forEach((zone, index) => checkZoneType(zone.type, ['zones', index, 'type']))
	scenario.pois.forEach((poi, index) => checkPoiType(poi.type, ['pois', index, 'type']))
	scenario.crews.forEach((crew, index) => {
		if (crew.team !== null && !teamNames.has(crew.team)) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['crews', index, 'team'],
				message: `references undeclared team "${crew.team}"`,
			})
		}
	})
	scenario.importBatches.forEach((batch, batchIndex) => {
		batch.pois.forEach((poi, poiIndex) =>
			checkPoiType(poi.type, ['importBatches', batchIndex, 'pois', poiIndex, 'type']),
		)
		if (batch.zoneType !== undefined)
			checkZoneType(batch.zoneType, ['importBatches', batchIndex, 'zoneType'])
	})
})

export type DemoScenario = z.infer<typeof demoScenarioSchema>
export type DemoScenarioLayer = DemoScenario['layers'][number]

// Parses and validates a scenario already read into memory — the pure half, unit
// tested directly with in-memory YAML strings (no filesystem, no network).
export function parseDemoScenario(yamlText: string, sourceLabel: string): DemoScenario {
	let raw: unknown
	try {
		raw = parseYaml(yamlText)
	} catch (error) {
		throw new DemoScenarioError(`${sourceLabel}: invalid YAML — ${(error as Error).message}`)
	}
	const result = demoScenarioSchema.safeParse(raw)
	if (!result.success) {
		const details = result.error.issues
			.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
			.join('\n')
		throw new DemoScenarioError(`${sourceLabel}: invalid scenario\n${details}`)
	}
	return result.data
}

// `--scenario` accepts either a bare name (resolved against
// docs/scenarios/<name>.yaml) or an explicit path (containing a slash, or ending in
// .yaml) — resolved against the repo root rather than cwd, so it behaves the same
// whether invoked via `pnpm --filter @faufil/api seed:demo` (cwd apps/api) or straight
// from the repo root.
export function resolveScenarioPath(scenarioArg: string): string {
	const looksLikePath = scenarioArg.includes('/') || scenarioArg.endsWith('.yaml')
	if (!looksLikePath) return path.join(SCENARIOS_DIR, `${scenarioArg}.yaml`)
	return path.isAbsolute(scenarioArg) ? scenarioArg : path.resolve(REPO_ROOT, scenarioArg)
}

// The I/O half: resolves the path, reads the file, delegates to `parseDemoScenario`.
export function loadDemoScenario(scenarioArg: string): DemoScenario {
	const resolvedPath = resolveScenarioPath(scenarioArg)
	let yamlText: string
	try {
		yamlText = readFileSync(resolvedPath, 'utf8')
	} catch {
		throw new DemoScenarioError(`scenario file not found: ${resolvedPath}`)
	}
	return parseDemoScenario(yamlText, resolvedPath)
}
