import { copyFile, mkdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { db, eq, layerLinks } from '@faufil/db'
import { LayerImportError, type LayerLink, type NumberStepsSummary } from '@faufil/domain'
import { emitLayerChanged } from '@faufil/shared'

import { type Perimeter, convertToPmtiles } from './gdal'
import type { FetchedSource } from './source'

type Executor = Pick<typeof db, 'select' | 'update'>

// /§4 — the Calques liés: their PMTiles files on the server's
// disk and the `layer_links` row that says what state each is in. A new file is
// written beside the old one and only swapped in once complete, so the previous
// version keeps being served until the conversion ends.
export function createLinkStore(layersDir: string) {
	async function writePmtiles(
		layerId: string,
		fetched: FetchedSource,
		layerNames: string[],
		perimeter: Perimeter | null,
	): Promise<{ fileRef: string; sizeBytes: number }> {
		await mkdir(layersDir, { recursive: true })
		const fileRef = `${layerId}-${Date.now()}.pmtiles`
		const temporary = join(layersDir, `${fileRef}.partial`)
		try {
			// A PMTiles source is already the file the map reads: copied, not converted.
			if (fetched.format === 'pmtiles') await copyFile(fetched.path, temporary)
			else await convertToPmtiles(fetched.format, fetched.path, layerNames, temporary, perimeter)
			const info = await stat(temporary)
			await rename(temporary, join(layersDir, fileRef))
			return { fileRef, sizeBytes: info.size }
		} catch (error) {
			await rm(temporary, { force: true })
			throw error
		}
	}

	// `inTransaction`: where the row is written, in practice the storage reservation.
	async function markReady(
		layerId: string,
		result: {
			fileRef: string
			sizeBytes: number
			featureCount: number
			numberSteps: NumberStepsSummary | null
		},
		inTransaction: (write: (tx: Executor) => Promise<void>) => Promise<void> = (write) => write(db),
	) {
		let previous: { fileRef: string | null } | undefined
		await inTransaction(async (tx) => {
			;[previous] = await tx
				.select({ fileRef: layerLinks.fileRef })
				.from(layerLinks)
				.where(eq(layerLinks.layerId, layerId))
			await tx
				.update(layerLinks)
				.set({
					fileRef: result.fileRef,
					sizeBytes: result.sizeBytes,
					featureCount: result.featureCount,
					numberSteps: result.numberSteps,
					status: 'ready',
					errorMessage: null,
					refreshedAt: new Date(),
				})
				.where(eq(layerLinks.layerId, layerId))
		})
		// The old file is served until this point, and only then dropped.
		if (previous?.fileRef && previous.fileRef !== result.fileRef) {
			await rm(join(layersDir, previous.fileRef), { force: true })
		}
	}

	// A converted file the storage limit refused: it never reaches a row.
	async function discardFile(fileRef: string) {
		await rm(join(layersDir, fileRef), { force: true })
	}

	async function markFailed(layerId: string, error: unknown) {
		const message = error instanceof LayerImportError ? error.message : 'La conversion a échoué.'
		await db
			.update(layerLinks)
			.set({ status: 'failed', errorMessage: message })
			.where(eq(layerLinks.layerId, layerId))
	}

	async function listLinks(operationId: string): Promise<LayerLink[]> {
		const rows = await db.select().from(layerLinks).where(eq(layerLinks.operationId, operationId))
		return rows.map(({ fileRef: _fileRef, sourceOptions: _options, ...row }) => row)
	}

	async function linkFile(layerId: string) {
		const [link] = await db.select().from(layerLinks).where(eq(layerLinks.layerId, layerId))
		if (!link?.fileRef) return null
		return { operationId: link.operationId, path: join(layersDir, link.fileRef) }
	}

	// A conversion that was running when the process stopped never finishes.
	async function recover() {
		const interrupted = await db
			.update(layerLinks)
			.set({ status: 'failed', errorMessage: 'La conversion a été interrompue, relancez-la.' })
			.where(eq(layerLinks.status, 'running'))
			.returning({ operationId: layerLinks.operationId })
		for (const operationId of new Set(interrupted.map((row) => row.operationId))) {
			emitLayerChanged(operationId)
		}
	}

	return { writePmtiles, markReady, discardFile, markFailed, listLinks, linkFile, recover }
}

export type LinkStore = ReturnType<typeof createLinkStore>
