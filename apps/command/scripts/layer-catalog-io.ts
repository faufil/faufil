// Network and file access of the catalog:layers script (layer-catalog.ts):
// the WMS checks' requests, the previous snapshot, the output file and the summary.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import type { CheckedSnapshotSummary } from '../src/lib/layer-catalog/checked-snapshot'
import type { Snapshot } from '../src/lib/layer-catalog/snapshot'
import type { WmsCheckIo } from '../src/lib/layer-catalog/wms-capabilities'

const REQUEST_TIMEOUT_MS = 30_000

export const wmsIo: WmsCheckIo = {
	async fetchText(url) {
		const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
		if (!response.ok) throw new Error(`GET ${url} answered ${response.status}`)
		return response.text()
	},
	async fetchIsImage(url) {
		const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
		const type = response.headers.get('content-type') ?? ''
		const body = await response.arrayBuffer()
		return response.ok && type.startsWith('image/') && body.byteLength > 0
	},
}

export function readSnapshotEntries(filePath: string): Snapshot['entries'] {
	if (!existsSync(filePath)) return []
	return (JSON.parse(readFileSync(filePath, 'utf-8')) as Snapshot).entries
}

// One entry per line: small on disk, diffs entry by entry (outside Biome).
export function writeSnapshot(filePath: string, snapshot: Snapshot): void {
	const { entries, ...meta } = snapshot
	const lines = entries.map((entry) => JSON.stringify(entry)).join(',\n')
	writeFileSync(filePath, `${JSON.stringify(meta).slice(0, -1)},"entries":[\n${lines}\n]}\n`)
}

export function printSummary(summary: CheckedSnapshotSummary): void {
	console.log(`Entries read:      ${summary.read}`)
	console.log(`Entries converted: ${summary.converted}`)
	console.log(`Kept from previous snapshot: ${summary.kept}`)
	console.log('Rejected by reason:')
	for (const [reason, count] of Object.entries(summary.rejected).sort((a, b) => b[1] - a[1])) {
		console.log(`  ${reason}: ${count}`)
	}
}
