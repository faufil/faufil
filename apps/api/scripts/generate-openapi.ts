// Writes the OpenAPI description of the public API (`/v1`) to
// apps/api/openapi.json, the same document `/v1/openapi.json` serves. Committed, so a
// change of the public contract shows in review. `--check` fails when the file is stale
// (also enforced by src/public-api/openapi-document.test.ts).
import { readFileSync, writeFileSync } from 'node:fs'

import { renderPublicApiDocument } from '../src/public-api/document'

const target = new URL('../openapi.json', import.meta.url)
const rendered = renderPublicApiDocument()

if (process.argv.includes('--check')) {
	if (readFileSync(target, 'utf8') !== rendered) {
		console.error('openapi.json is stale: run `pnpm --filter @faufil/api docs:openapi`')
		process.exit(1)
	}
} else {
	writeFileSync(target, rendered)
}
// Importing the router opens the database pool and the event bus: leave without them.
process.exit(0)
