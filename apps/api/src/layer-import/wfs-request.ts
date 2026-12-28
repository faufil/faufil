import { open, stat } from 'node:fs/promises'
import { LayerImportError, type LayerImportUrlSource } from '@faufil/domain'

import type { SafeFetcher } from './ssrf'
import { WFS_REQUEST_PARAMS } from './wfs-capabilities'

// The GetFeature request of a WFS source and the reading of its answer.

export function wfsRequestUrl(fetcher: SafeFetcher, source: LayerImportUrlSource): string {
	const url = fetcher.parseUrl(source.url)
	for (const key of [...url.searchParams.keys()]) {
		if (WFS_REQUEST_PARAMS.includes(key.toLowerCase())) {
			url.searchParams.delete(key)
		}
	}
	// A source kept before the capabilities were read has no version: asked as it always was.
	const version = source.version ?? '2.0.0'
	url.searchParams.set('service', 'WFS')
	url.searchParams.set('version', version)
	url.searchParams.set('request', 'GetFeature')
	// `typeNames` came with WFS 2.0; before it the parameter is `typeName`.
	url.searchParams.set(version === '2.0.0' ? 'typeNames' : 'typeName', source.typeName ?? '')
	// WFS 1.0 has no output format to ask for: GML2 is what it answers.
	if (version !== '1.0.0') {
		url.searchParams.set('outputFormat', source.outputFormat ?? 'application/json')
	}
	if (!source.version || source.srsName) {
		url.searchParams.set('srsName', source.srsName ?? 'EPSG:4326')
	}
	return url.toString()
}

// What a WFS answers when it is not data: nothing, or a ServiceException / ExceptionReport.
// The reading is by the head of the file, since the data can be 200 Mo.
export async function checkWfsAnswer(path: string): Promise<void> {
	if ((await stat(path)).size === 0) {
		throw new LayerImportError('empty-response', 'Le serveur a répondu sans rien envoyer.')
	}
	const file = await open(path, 'r')
	let head: string
	try {
		const buffer = Buffer.alloc(4096)
		const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)
		head = buffer.subarray(0, bytesRead).toString('utf8')
	} finally {
		await file.close()
	}
	if (!/<(?:[\w.-]+:)?(ServiceExceptionReport|ExceptionReport)\b/.test(head)) return
	const text = (
		/<(?:[\w.-]+:)?(?:ServiceException|ExceptionText)\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?(?:ServiceException|ExceptionText)>/.exec(
			head,
		)?.[1] ?? ''
	)
		.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 300)
	const message = text || 'Le serveur a refusé la demande.'
	const locator = /\blocator\s*=\s*["']([^"']*)["']/i.exec(head)?.[1] ?? ''
	if (/output\s*format|format de sortie|version/i.test(`${locator} ${text}`)) {
		throw new LayerImportError('unsupported-output', message)
	}
	throw new LayerImportError('unknown-layer', message)
}
