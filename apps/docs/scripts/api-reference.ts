// La page « Référence de l'API » de la rubrique Développeurs, en français et en anglais, écrite
// depuis apps/api/openapi.json par `node scripts/api-reference.ts` (depuis apps/docs) ;
// tests/api-reference.test.ts échoue quand elles ne suivent plus le fichier. Le français est rangé
// sous le texte anglais : un texte changé dans l'API fait échouer le script sans sa traduction.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

type Locale = 'fr' | 'en'
type Schema = {
	type?: string
	properties?: Record<string, Schema>
	required?: string[]
	items?: Schema
	anyOf?: Schema[]
}
type Operation = {
	operationId?: string
	summary?: string
	description?: string
	tags?: string[]
	security?: Record<string, string[]>[]
	parameters?: { in: string; name: string; required?: boolean }[]
	requestBody?: { content: Record<string, { schema: Schema }> }
	responses: Record<string, { content?: Record<string, { schema: Schema }> }>
}
export type OpenApiDocument = { paths: Record<string, Record<string, Operation>> }

const DOCS_DIR = join(fileURLToPath(new URL('.', import.meta.url)), '..')
export const OPENAPI_FILE = join(DOCS_DIR, '..', 'api', 'openapi.json')
export const PAGE = 'developpeurs/reference.md'
export const PAGE_FILES: Record<Locale, string> = {
	fr: join(DOCS_DIR, 'docs', PAGE),
	en: join(DOCS_DIR, 'i18n', 'en', 'docusaurus-plugin-content-docs', 'current', PAGE),
}

const TAGS: Record<string, { id: string; fr: string; en: string }> = {
	account: { id: 'compte', fr: 'Compte', en: 'Account' },
	operations: { id: 'operations', fr: 'Opérations', en: 'Operations' },
	layers: { id: 'calques', fr: 'Calques', en: 'Layers' },
	positions: { id: 'positions', fr: 'Positions', en: 'Positions' },
	places: { id: 'poi-et-zones', fr: 'POI et Zones', en: 'POIs and Zones' },
	training: { id: 'entrainement', fr: 'Entraînement', en: 'Training' },
	connectors: { id: 'connecteurs', fr: 'Connecteurs', en: 'Connectors' },
}

const FRENCH: Record<string, string> = {
	"The token's person and permissions.": 'La personne du jeton et ses permissions.',
	'The Operations the person belongs to.': 'Les Opérations dont la personne est membre.',
	'Layers, their objects and sources.': 'Les calques, leurs objets et leurs sources.',
	'Create a layer.': 'Créer un calque.',
	'The last position of each Asset.': 'La dernière position de chaque Moyen.',
	"One Asset's trail over a window.": "La Trace d'un Moyen entre deux dates.",
	'POIs and their types.': 'Les POI et leurs types.',
	'Zones and their types.': 'Les Zones et leurs types.',
	'Change or move a layer: the fields sent.':
		'Modifier ou déplacer un calque : seuls les champs envoyés changent.',
	'Delete a layer and all it holds.': "Supprimer un calque et tout ce qu'il contient.",
	'Add an object to a layer.': 'Ajouter un objet à un calque.',
	'Change an object: the fields sent.': 'Modifier un objet : seuls les champs envoyés changent.',
	'Delete an object.': 'Supprimer un objet.',
	'Write a sent file into a layer.': 'Écrire dans un calque un fichier déjà envoyé.',
	'Send a file to import, and read what it holds.':
		"Envoyer un fichier à importer, et lire ce qu'il contient.",
	'The Organizations where the person may create a training Operation.':
		"Les Organisations où la personne peut créer une Opération d'entraînement.",
	'Create an open training Operation, its content and its characters.':
		"Créer une Opération d'entraînement ouverte, son contenu et ses personnages.",
	'Make a character act: one gesture of the App Terrain.':
		"Faire agir un personnage : un geste de l'App Terrain.",
	'Close a training Operation.': "Clôturer une Opération d'entraînement.",
	'Delete a training Operation and its characters.':
		"Supprimer une Opération d'entraînement et ses personnages.",
	'What the person does in the Operation, read in one call.':
		"Ce que fait la personne dans l'Opération, lu en un seul appel.",
	'Send the readings of devices enrolled in a Connector.':
		'Envoyer les relevés des appareils inscrits dans un Connecteur.',
	"Authenticate with the Connector's key: `Authorization: Bearer fck_…`. Each reading has `deviceId`, `lat`, `lon`, `capturedAt` (ISO 8601), and optionally `deviceName`, `accuracy` (m, 30 when absent), `heading` (degrees), `speed` (m/s), `altitude` (m, not kept yet), `batteryLevel` (%). One result per reading, in order: `stored`, `duplicate`, `unknown_device`, `not_linked`, `paused`, `operation_not_open`, `operation_closed`, `too_many`, `invalid`. A refused reading does not stop the others.":
		"S'authentifier avec la clé du Connecteur : `Authorization: Bearer fck_…`. Chaque relevé porte `deviceId`, `lat`, `lon`, `capturedAt` (ISO 8601), et au choix `deviceName`, `accuracy` (m, 30 sans valeur), `heading` (degrés), `speed` (m/s), `altitude` (m, pas encore gardée), `batteryLevel` (%). Un résultat par relevé, dans l'ordre : `stored`, `duplicate`, `unknown_device`, `not_linked`, `paused`, `operation_not_open`, `operation_closed`, `too_many`, `invalid`. Un relevé refusé n'empêche pas les autres.",
	'Formats: geojson, kml, gpx, geopackage, shapefile (a shapefile as a zip). At most 200 MB. Then commit the returned `stageId`.':
		"Formats : geojson, kml, gpx, geopackage, shapefile (un shapefile dans un zip). Au plus 200 Mo. Envoyer ensuite le `stageId` reçu à la route d'écriture.",
}

const WORDS = {
	fr: {
		title: "Référence de l'API",
		description: 'Toutes les routes de /v1.',
		share:
			"Les routes de l'API Faufil /v1 : permission, paramètres, réponse et erreurs de chacune.",
		intro: [
			"Les routes de `/v1`, tirées de la description OpenAPI de l'API. Chaque instance sert cette description à `/v1/openapi.json`, lisible par tout outil OpenAPI.",
			"Une adresse ci-dessous suit celle de l'API, par exemple `https://api.faufil.app/v1/me`. Chaque appel porte `Authorization: Bearer <jeton d'accès>`.",
		],
		permission: 'Permission',
		anyToken: 'aucune, tout jeton valide',
		connectorKey: 'clé de Connecteur (`fck_…`)',
		parameters: 'Paramètres',
		path: 'chemin',
		query: 'requête',
		optional: 'facultatif',
		body: 'Corps',
		json: 'JSON',
		form: 'formulaire multipart',
		response: 'Réponse',
		errors: 'Erreurs',
		colon: ' :',
	},
	en: {
		title: 'API reference',
		description: 'Every /v1 route.',
		share:
			"The routes of Faufil's /v1 API: the permission, parameters, response and errors of each.",
		intro: [
			"The `/v1` routes, taken from the API's OpenAPI description. Every instance serves this description at `/v1/openapi.json`, readable by any OpenAPI tool.",
			"An address below follows the API's, for example `https://api.faufil.app/v1/me`. Every call carries `Authorization: Bearer <access token>`.",
		],
		permission: 'Permission',
		anyToken: 'none, any valid token',
		connectorKey: 'Connector key (`fck_…`)',
		parameters: 'Parameters',
		path: 'path',
		query: 'query',
		optional: 'optional',
		body: 'Body',
		json: 'JSON',
		form: 'multipart form',
		response: 'Response',
		errors: 'Errors',
		colon: ':',
	},
} as const

const METHOD_ORDER = ['get', 'post', 'put', 'patch', 'delete']

function translate(text: string | undefined, locale: Locale, where: string): string {
	if (!text) throw new Error(`${where} : pas de résumé dans openapi.json`)
	if (locale === 'en') return text
	const french = FRENCH[text]
	if (!french) throw new Error(`${where} : traduire « ${text} » dans scripts/api-reference.ts`)
	return french
}

/** Le schéma sans son `anyOf` avec `null`. */
function nonNullable(schema: Schema): Schema {
	return schema.anyOf?.find((option) => option.type !== 'null') ?? schema
}

function fieldNames(schema: Schema | undefined): string[] {
	return Object.keys(nonNullable(schema ?? {}).properties ?? {})
}

/** Les champs d'une réponse, avec ceux des objets qu'ils portent : `pois` (`id`, `name`). */
function responseFields(schema: Schema): string {
	const properties = nonNullable(schema).properties ?? {}
	return Object.entries(properties)
		.map(([name, field]) => {
			const value = nonNullable(field)
			const inner = fieldNames(value.type === 'array' ? value.items : value)
			return inner.length
				? `\`${name}\` (${inner.map((n) => `\`${n}\``).join(', ')})`
				: `\`${name}\``
		})
		.join(', ')
}

function bodyFields(schema: Schema, words: (typeof WORDS)[Locale]): string {
	const required = new Set(schema.required ?? [])
	return fieldNames(schema)
		.map((name) => (required.has(name) ? `\`${name}\`` : `\`${name}\` (${words.optional})`))
		.join(', ')
}

function line(label: string, value: string, words: (typeof WORDS)[Locale]): string {
	return `- **${label}**${words.colon} ${value}`
}

function routeSection(method: string, path: string, op: Operation, locale: Locale): string[] {
	const words = WORDS[locale]
	const where = `${method.toUpperCase()} ${path}`
	const anchor = `${method}${path}`
		.replace(/[{}]/g, '')
		.replace(/[^a-z0-9]+/gi, '-')
		.toLowerCase()
	const out = [`### \`${where}\` {#${anchor}}`, '', translate(op.summary, locale, where), '']
	if (op.description) out.push(translate(op.description, locale, where), '')
	const permission = op.security?.flatMap((requirement) => Object.values(requirement).flat())[0]
	const who = op.security?.some((r) => 'ConnectorKey' in r) ? words.connectorKey : words.anyToken
	out.push(line(words.permission, permission ? `\`${permission}\`` : who, words))
	const params = (op.parameters ?? []).map((p) => {
		const place = p.in === 'path' ? words.path : words.query
		return `\`${p.name}\` (${p.required ? place : `${place}, ${words.optional}`})`
	})
	if (params.length) out.push(line(words.parameters, params.join(', '), words))
	for (const [type, { schema }] of Object.entries(op.requestBody?.content ?? {})) {
		const kind = type === 'application/json' ? words.json : words.form
		out.push(line(words.body, `${kind}, ${bodyFields(schema, words)}`, words))
	}
	const ok = op.responses['200']?.content?.['application/json']?.schema
	if (ok) out.push(line(words.response, responseFields(ok), words))
	const errors = Object.keys(op.responses).filter((status) => status !== '200')
	out.push(line(words.errors, errors.join(', '), words), '')
	return out
}

function frontMatter(locale: Locale): string[] {
	const words = WORDS[locale]
	return [
		'---',
		`title: "${words.title}"`,
		'icon: book-open',
		`description: "${words.description}"`,
		`share_description: "${words.share}"`,
		'---',
		'',
		'{/* Écrit par apps/docs/scripts/api-reference.ts depuis apps/api/openapi.json. */}',
		'',
		`# ${words.title}`,
		'',
	]
}

export function renderReference(document: OpenApiDocument, locale: Locale): string {
	const routes = Object.entries(document.paths)
		.flatMap(([path, item]) => Object.entries(item).map(([method, op]) => ({ path, method, op })))
		.sort(
			(a, b) =>
				a.path.localeCompare(b.path) ||
				METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method),
		)
	const out = frontMatter(locale)
	for (const paragraph of WORDS[locale].intro) out.push(paragraph, '')
	for (const tag of Object.keys(TAGS)) {
		const inTag = routes.filter((route) => route.op.tags?.[0] === tag)
		if (!inTag.length) continue
		out.push(`## ${TAGS[tag][locale]} {#${TAGS[tag].id}}`, '')
		for (const { method, path, op } of inTag) out.push(...routeSection(method, path, op, locale))
	}
	const unknown = routes.filter((route) => !TAGS[route.op.tags?.[0] ?? ''])
	if (unknown.length) {
		const names = unknown.map((route) => `${route.method.toUpperCase()} ${route.path}`).join(', ')
		throw new Error(`rubrique inconnue pour ${names} : l'ajouter à TAGS`)
	}
	return `${out.join('\n').trimEnd()}\n`
}

export function readOpenApi(): OpenApiDocument {
	return JSON.parse(readFileSync(OPENAPI_FILE, 'utf8')) as OpenApiDocument
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const document = readOpenApi()
	for (const locale of ['fr', 'en'] as const) {
		writeFileSync(PAGE_FILES[locale], renderReference(document, locale))
	}
}
