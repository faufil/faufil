// Regenerates src/lib/layer-catalog/snapshot.json from the published
// catalog.json. Usage:
//   pnpm --filter @faufil/command catalog:layers [--offline] [path/to/catalog.json]
// Without a path it fetches the published file; the app itself never calls
// the catalog at runtime (self-hosting, offline). `--offline` skips the WMS
// projection checks and keeps what the previous snapshot had.

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { buildCheckedSnapshot } from '../src/lib/layer-catalog/checked-snapshot'
import type { CatalogSourceEntry } from '../src/lib/layer-catalog/convert'
import { verifyWmsProjections } from '../src/lib/layer-catalog/wms-capabilities'
import { printSummary, readSnapshotEntries, wmsIo, writeSnapshot } from './layer-catalog-io'

const CATALOG_URL = 'https://lambda2.github.io/geostrata/catalog.json'
const OUTPUT_PATH = path.resolve(__dirname, '../src/lib/layer-catalog/snapshot.json')

async function loadCatalog(localPath: string | undefined): Promise<CatalogSourceEntry[]> {
	if (localPath) return JSON.parse(readFileSync(localPath, 'utf-8')) as CatalogSourceEntry[]
	const response = await fetch(CATALOG_URL)
	if (!response.ok) throw new Error(`GET ${CATALOG_URL} answered ${response.status}`)
	return (await response.json()) as CatalogSourceEntry[]
}

async function main() {
	const args = process.argv.slice(2)
	const localPath = args.find((arg) => !arg.startsWith('--'))
	const checked = await verifyWmsProjections(await loadCatalog(localPath), {
		io: wmsIo,
		previous: readSnapshotEntries(OUTPUT_PATH),
		offline: args.includes('--offline'),
	})
	const { snapshot, summary } = buildCheckedSnapshot(checked, {
		generatedAt: new Date().toISOString().slice(0, 10),
		// The file name only: the app never names the catalog it comes from.
		source: path.basename(localPath ?? new URL(CATALOG_URL).pathname),
	})
	writeSnapshot(OUTPUT_PATH, snapshot)
	printSummary(summary)
}

main().catch((error) => {
	console.error(error)
	process.exit(1)
})
