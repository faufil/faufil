import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { layerLinks } from '@faufil/db'
import {
	LayerImportError,
	type LayerImportFormat,
	type LayerImportUrlSource,
	layerImportFormatFromFileName,
} from '@faufil/domain'

import { UPLOAD_EXTENSION } from './gdal-input'
import { type FetchedSource, fetchUrlSource } from './source'
import type { SafeFetcher } from './ssrf'

// A dropped file, written where GDAL reads it.
export async function saveUpload(
	directory: string,
	format: LayerImportFormat,
	data: Uint8Array,
): Promise<FetchedSource> {
	const path = join(directory, `upload.${UPLOAD_EXTENSION[format] ?? format}`)
	await writeFile(path, data)
	return { path, format, sizeBytes: data.byteLength }
}

// The source of a Calque lié, fetched again: the file dropped again, or its address.
export function refetchLinkSource(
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
export function refreshUploadOf(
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
