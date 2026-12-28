import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { and, db, eq, layerLinks, layers } from '@faufil/db'
import {
	LAYER_IMPORT_FEATURE_THRESHOLD,
	LayerImportError,
	type LayerImportFormat,
	type LayerImportSummary,
	type LayerImportUrlSource,
	generateId,
	layerImportFormatFromFileName,
	nextPosition,
	summarizeNumberSteps,
} from '@faufil/domain'
import { emitLayerChanged, logSystemEvent } from '@faufil/shared'

import { filterToPerimeter } from './analyze'
import { UPLOAD_EXTENSION } from './gdal-input'
import { type ImportedObject, insertImportedObjects } from './insert-objects'
import { inspectAddress, resolveWfsSource } from './inspect'
import { createLinkStore } from './link-store'
import { perimeterOf } from './read-source'
import { type FetchedSource, MAX_DOWNLOAD_BYTES, fetchUrlSource, urlSourceOptions } from './source'
import { type SafeFetcher, createSafeFetcher } from './ssrf'
import { linkNumberSteps, readForLink, readForStage } from './stage-read'
import {
	assertImportFits,
	markLinkReadyWithinLimit,
	writeObjectsWithinLimit,
} from './storage-check'

// -§4/§6 — the import service: read a source, summarise it,
// then either turn it into Objets de calque (≤ 2 000) or into a Calque lié backed
// by a PMTiles file on the server's disk.
//
// Long work runs outside the request, on an in-memory queue of one: a conversion
// can take minutes and hold a lot of memory, so one heavy job at a time per
// instance. A table of jobs was not needed: what the App PC has to read after a
// restart is the state of each Calque lié, which already lives in `layer_links`
// (`running` rows left by a crash are marked failed at startup by `recover`).

const STAGE_TTL_MS = 30 * 60_000

interface Stage {
	id: string
	directory: string
	operationId: string
	userId: string
	fetched: FetchedSource
	originalName: string
	kind: 'file' | 'url'
	url: string | null
	options: Record<string, string>
	layerNames: string[]
	geoJsonFiles: string[]
	validObjects: ImportedObject[]
	invalidCount: number
	featureTotal: number
	expiresAt: number
}

export type CommitTarget = { layerId: string } | { name: string; parentLayerId?: string | null }

export type CommitResult =
	| { kind: 'features'; layerId: string; created: number; skipped: number }
	| { kind: 'linked'; layerId: string; status: 'running' }

export interface LayerImportServiceOptions {
	fetcher?: SafeFetcher
	// Where the PMTiles files of the Calques liés live.
	layersDir: string
	workRoot?: string
	threshold?: number
}

async function saveUpload(
	directory: string,
	format: LayerImportFormat,
	data: Uint8Array,
): Promise<FetchedSource> {
	const path = join(directory, `upload.${UPLOAD_EXTENSION[format] ?? format}`)
	await writeFile(path, data)
	return { path, format, sizeBytes: data.byteLength }
}

export function createLayerImportService(options: LayerImportServiceOptions) {
	const fetcher = options.fetcher ?? createSafeFetcher()
	const workRoot = options.workRoot ?? join(tmpdir(), 'navis-layer-import')
	const threshold = options.threshold ?? LAYER_IMPORT_FEATURE_THRESHOLD
	const stages = new Map<string, Stage>()
	const pending = new Set<Promise<unknown>>()
	const store = createLinkStore(options.layersDir)

	// ---- one heavy job at a time -------------------------------------------
	let tail: Promise<unknown> = Promise.resolve()
	function exclusive<T>(job: () => Promise<T>): Promise<T> {
		const run = tail.then(job, job)
		tail = run.catch(() => undefined)
		return run
	}

	function track<T>(promise: Promise<T>): Promise<T> {
		pending.add(promise)
		const done = () => pending.delete(promise)
		promise.then(done, done)
		return promise
	}

	// ---- helpers -------------------------------------------------------------
	async function removeStage(stage: Stage) {
		stages.delete(stage.id)
		await rm(stage.directory, { recursive: true, force: true })
	}

	const sweeper = setInterval(() => {
		const now = Date.now()
		for (const stage of stages.values()) {
			if (stage.expiresAt <= now) void removeStage(stage)
		}
	}, 60_000)
	sweeper.unref()

	async function newDirectory(): Promise<string> {
		await mkdir(workRoot, { recursive: true })
		return mkdtemp(join(workRoot, 'job-'))
	}

	// ---- 1. read and summarise ---------------------------------------------------
	async function stage(input: {
		operationId: string
		userId: string
		originalName: string
		kind: 'file' | 'url'
		url: string | null
		options: Record<string, string>
		obtain: (directory: string) => Promise<FetchedSource>
	}): Promise<{ stageId: string; summary: LayerImportSummary }> {
		return exclusive(async () => {
			const directory = await newDirectory()
			try {
				const fetched = await input.obtain(directory)
				await assertImportFits(input.operationId, fetched.sizeBytes)
				const format = input.options.format as LayerImportFormat | undefined
				const reading = await readForStage(fetched, directory, {
					operationId: input.operationId,
					format,
					threshold,
				})
				const id = randomUUID()
				stages.set(id, {
					id,
					directory,
					operationId: input.operationId,
					userId: input.userId,
					fetched,
					originalName: input.originalName,
					kind: input.kind,
					url: input.url,
					options: input.options,
					layerNames: reading.layerNames,
					geoJsonFiles: reading.geoJsonFiles,
					validObjects: reading.validObjects,
					invalidCount: reading.invalidCount,
					featureTotal: reading.featureTotal,
					expiresAt: Date.now() + STAGE_TTL_MS,
				})
				return { stageId: id, summary: reading.summary }
			} catch (error) {
				await rm(directory, { recursive: true, force: true })
				throw error
			}
		})
	}

	async function summarizeUpload(input: {
		operationId: string
		userId: string
		fileName: string
		data: Uint8Array
	}) {
		const format = layerImportFormatFromFileName(input.fileName)
		if (!format) {
			throw new LayerImportError('unsupported-format', 'Format de fichier non reconnu.')
		}
		if (input.data.byteLength > MAX_DOWNLOAD_BYTES) {
			throw new LayerImportError('too-large', 'Le fichier est trop volumineux.')
		}
		return stage({
			operationId: input.operationId,
			userId: input.userId,
			originalName: input.fileName,
			kind: 'file',
			url: null,
			options: {},
			obtain: (directory) => saveUpload(directory, format, input.data),
		})
	}

	async function summarizeUrl(input: {
		operationId: string
		userId: string
		source: LayerImportUrlSource
	}) {
		// A WFS is read as its server announces itself (version, output format, projection),
		// and the link keeps that to refresh the layer the same way.
		const source = await resolveWfsSource(fetcher, input.source)
		return stage({
			operationId: input.operationId,
			userId: input.userId,
			originalName: new URL(source.url).hostname,
			kind: 'url',
			url: source.url,
			options: { format: source.format, ...urlSourceOptions(source) },
			obtain: (directory) => fetchUrlSource(fetcher, source, directory),
		})
	}

	// ---- 2. commit a staged source ------------------------------------------------
	function requireStage(stageId: string, operationId: string, userId: string): Stage {
		const found = stages.get(stageId)
		if (
			!found ||
			found.expiresAt <= Date.now() ||
			found.operationId !== operationId ||
			found.userId !== userId
		) {
			throw new LayerImportError('stage-expired', 'La lecture de la source a expiré, recommencez.')
		}
		return found
	}

	async function createLayerRow(
		tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
		input: { operationId: string; userId: string; name: string; parentLayerId: string | null },
	): Promise<string> {
		const siblings = await tx
			.select({ position: layers.position, parentLayerId: layers.parentLayerId })
			.from(layers)
			.where(eq(layers.operationId, input.operationId))
		const id = generateId()
		await tx.insert(layers).values({
			id,
			operationId: input.operationId,
			parentLayerId: input.parentLayerId,
			name: input.name,
			position: nextPosition(
				siblings.filter((s) => s.parentLayerId === input.parentLayerId).map((s) => s.position),
			),
			createdByUserId: input.userId,
		})
		return id
	}

	// The target, or the folder a new Calque goes into, is one of this Operation's.
	async function requireLayerInOperation(layerId: string, operationId: string) {
		const [row] = await db
			.select({ id: layers.id })
			.from(layers)
			.where(and(eq(layers.id, layerId), eq(layers.operationId, operationId)))
		if (!row) throw new LayerImportError('unreadable', 'Calque introuvable dans cette Opération.')
	}

	async function requireTargetLayer(layerId: string, operationId: string) {
		await requireLayerInOperation(layerId, operationId)
		const [link] = await db.select().from(layerLinks).where(eq(layerLinks.layerId, layerId))
		if (link) throw new LayerImportError('unreadable', 'Un Calque lié est en lecture seule.')
	}

	// The Objets a commit writes (the Périmètre ones when asked), refusing an empty
	// commit; a PMTiles has none and needs none.
	async function objectsToCommit(
		staged: Stage,
		operationId: string,
		{ perimeterOnly, copied }: { perimeterOnly: boolean; copied: boolean },
	) {
		const perimeter = perimeterOnly ? await perimeterOf(operationId) : null
		if (perimeterOnly && !perimeter) {
			throw new LayerImportError('unreadable', 'Cette Opération n’a pas de Périmètre.')
		}
		const objects = filterToPerimeter(staged.validObjects, perimeter)
		if (objects.length === 0 && !copied) {
			throw new LayerImportError('invalid-geometries', 'Aucun objet à importer.', {
				validCount: 0,
				invalidCount: staged.invalidCount,
			})
		}
		return { perimeter, objects }
	}

	type CommitInput = {
		stageId: string
		operationId: string
		userId: string
		target: CommitTarget
		perimeterOnly: boolean
	}

	// The reading is taken out before anything is written, so a second commit
	// of the same one finds nothing; it is put back if the write fails.
	async function commit(input: CommitInput): Promise<CommitResult> {
		const staged = requireStage(input.stageId, input.operationId, input.userId)
		stages.delete(staged.id)
		try {
			return await commitStaged(staged, input)
		} catch (error) {
			stages.set(staged.id, staged)
			throw error
		}
	}

	async function commitStaged(staged: Stage, input: CommitInput): Promise<CommitResult> {
		// A PMTiles is copied whole into a Calque lié: no objects, no Périmètre.
		const copied = staged.fetched.format === 'pmtiles'
		const perimeterOnly = input.perimeterOnly && !copied
		const { perimeter, objects } = await objectsToCommit(staged, input.operationId, {
			perimeterOnly,
			copied,
		})
		if ('layerId' in input.target) await requireTargetLayer(input.target.layerId, input.operationId)
		else if (input.target.parentLayerId)
			await requireLayerInOperation(input.target.parentLayerId, input.operationId)

		if (!copied && objects.length <= threshold) {
			// Objets de calque: the whole conversion already happened while staging.
			const layerId = await writeObjectsWithinLimit(input.operationId, objects, async (tx) => {
				const target = input.target
				const id =
					'layerId' in target
						? target.layerId
						: await createLayerRow(tx, {
								operationId: input.operationId,
								userId: input.userId,
								name: target.name,
								parentLayerId: target.parentLayerId ?? null,
							})
				const { operationId, userId } = input
				await insertImportedObjects(tx, { operationId, userId, layerId: id, objects })
				return id
			})
			await logSystemEvent({
				operationId: input.operationId,
				actorId: input.userId,
				code: 'LAYER_IMPORTED',
				description: `Import « ${staged.originalName} » (${summaryFormat(staged)}) : ${objects.length} objets.`,
				visibility: 'OPERATION',
				targetType: 'layer',
				targetId: layerId,
			})
			emitLayerChanged(input.operationId)
			await removeStage(staged)
			return {
				kind: 'features',
				layerId,
				created: objects.length,
				skipped: staged.invalidCount,
			}
		}

		// Calque lié: the Calque and its link row exist at once, with status `running`;
		// the conversion goes on in the queue.
		if ('layerId' in input.target) {
			throw new LayerImportError(
				'unsupported-format',
				'Un Calque lié est toujours un nouveau Calque.',
			)
		}
		const target = input.target
		await assertImportFits(input.operationId, staged.fetched.sizeBytes)
		const layerId = await db.transaction(async (tx) => {
			const id = await createLayerRow(tx, {
				operationId: input.operationId,
				userId: input.userId,
				name: target.name,
				parentLayerId: target.parentLayerId ?? null,
			})
			await tx.insert(layerLinks).values({
				layerId: id,
				operationId: input.operationId,
				sourceKind: staged.kind,
				sourceFormat: staged.options.format ?? staged.fetched.format,
				sourceUrl: staged.url,
				sourceOptions: staged.options,
				originalName: staged.originalName,
				featureCount: objects.length,
				perimeterOnly,
				status: 'running',
			})
			return id
		})
		emitLayerChanged(input.operationId)
		track(
			exclusive(async () => {
				try {
					const written = await store.writePmtiles(
						layerId,
						staged.fetched,
						staged.layerNames,
						perimeter,
					)
					await markLinkReadyWithinLimit(store, {
						operationId: input.operationId,
						layerId,
						written,
						featureCount: objects.length,
						numberSteps: copied ? null : summarizeNumberSteps(objects),
						previousBytes: 0,
					})
					await logSystemEvent({
						operationId: input.operationId,
						actorId: input.userId,
						code: 'LAYER_IMPORTED',
						description: `Import « ${staged.originalName} » (${summaryFormat(staged)}) : calque lié${copied ? '' : `, ${objects.length} objets`}.`,
						visibility: 'OPERATION',
						targetType: 'layer',
						targetId: layerId,
					})
				} catch (error) {
					await store.markFailed(layerId, error)
				} finally {
					await removeStage(staged)
					emitLayerChanged(input.operationId)
				}
			}),
		)
		return { kind: 'linked', layerId, status: 'running' }
	}

	function summaryFormat(staged: Stage): string {
		return staged.options.format ?? staged.fetched.format
	}

	// ---- 3. refresh a Calque lié -----------------------------------------------------
	async function refresh(input: {
		layerId: string
		operationId: string
		userId: string
		// A file dropped again; required for a link that came from a file.
		upload?: { fileName: string; data: Uint8Array }
	}): Promise<{ status: 'running' }> {
		const [link] = await db
			.select()
			.from(layerLinks)
			.where(
				and(eq(layerLinks.layerId, input.layerId), eq(layerLinks.operationId, input.operationId)),
			)
		if (!link) throw new LayerImportError('unreadable', 'Ce Calque n’est pas un Calque lié.')
		if (link.status === 'running') {
			throw new LayerImportError('busy', 'Une conversion est déjà en cours pour ce Calque.')
		}
		const upload =
			link.sourceKind === 'file' ? refreshUploadOf(link.sourceFormat, input.upload) : null
		if (upload) await assertImportFits(input.operationId, upload.data.byteLength - link.sizeBytes)
		await db
			.update(layerLinks)
			.set({ status: 'running', errorMessage: null })
			.where(eq(layerLinks.layerId, input.layerId))
		emitLayerChanged(input.operationId)

		track(
			exclusive(async () => {
				const directory = await newDirectory()
				try {
					const fetched = await refetchLinkSource(fetcher, link, upload, directory)
					await assertImportFits(input.operationId, fetched.sizeBytes - link.sizeBytes)
					const { names, total } = await readForLink(fetched)
					const perimeter = link.perimeterOnly ? await perimeterOf(input.operationId) : null
					const written = await store.writePmtiles(input.layerId, fetched, names, perimeter)
					const numberSteps = await linkNumberSteps(fetched, names, directory, perimeter)
					// A driver that cannot count (OpenStreetMap) leaves the previous count in place.
					await markLinkReadyWithinLimit(store, {
						operationId: input.operationId,
						layerId: input.layerId,
						written,
						featureCount: total > 0 ? total : link.featureCount,
						numberSteps,
						previousBytes: link.sizeBytes,
					})
					await logSystemEvent({
						operationId: input.operationId,
						actorId: input.userId,
						code: 'LAYER_LINK_REFRESHED',
						description: `Calque lié « ${link.originalName} » actualisé${total > 0 ? ` : ${total} objets` : ''}.`,
						visibility: 'OPERATION',
						targetType: 'layer',
						targetId: input.layerId,
					})
				} catch (error) {
					await store.markFailed(input.layerId, error)
				} finally {
					await rm(directory, { recursive: true, force: true })
					emitLayerChanged(input.operationId)
				}
			}),
		)
		return { status: 'running' }
	}

	return {
		summarizeUpload,
		summarizeUrl,
		inspect: (address: string) => inspectAddress(fetcher, address),
		commit,
		refresh,
		listLinks: store.listLinks,
		linkFile: store.linkFile,
		recover: store.recover,
		// Test hook: resolves once every background job has ended.
		async idle() {
			while (pending.size > 0) await Promise.allSettled([...pending])
		},
		async dispose() {
			clearInterval(sweeper)
			for (const staged of [...stages.values()]) await removeStage(staged)
		},
	}
}

// The source of a Calque lié, fetched again: the file dropped again, or its address.
function refetchLinkSource(
	fetcher: SafeFetcher,
	link: typeof layerLinks.$inferSelect,
	upload: { format: LayerImportFormat; data: Uint8Array } | null,
	directory: string,
): Promise<FetchedSource> {
	if (upload) return saveUpload(directory, upload.format, upload.data)
	const { typeName, query, version, outputFormat, srsName, layer } = link.sourceOptions
	const source: LayerImportUrlSource = {
		url: link.sourceUrl ?? '',
		format: link.sourceFormat as LayerImportUrlSource['format'],
		version: version as LayerImportUrlSource['version'],
		typeName,
		query,
		outputFormat,
		srsName,
		layer,
	}
	return fetchUrlSource(fetcher, source, directory)
}

// The file dropped again to refresh a Calque lié that came from a file.
function refreshUploadOf(
	sourceFormat: string,
	upload: { fileName: string; data: Uint8Array } | undefined,
): { format: LayerImportFormat; data: Uint8Array } {
	if (!upload) {
		throw new LayerImportError(
			'unsupported-format',
			'Redéposez le fichier pour actualiser ce Calque.',
		)
	}
	const format = layerImportFormatFromFileName(upload.fileName)
	if (!format) throw new LayerImportError('unsupported-format', 'Format de fichier non reconnu.')
	if (format !== sourceFormat) {
		throw new LayerImportError(
			'unsupported-format',
			'Le fichier redéposé doit avoir le même format que la source d’origine.',
		)
	}
	return { format, data: upload.data }
}

export type LayerImportService = ReturnType<typeof createLayerImportService>
