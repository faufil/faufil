// Writes apps/api/.env.example from the declarations in packages/domain/src/server-config.ts.
// `--check` writes nothing and exits 1 when the committed file is stale; CI runs it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderEnvExample } from '@faufil/domain'

const target = fileURLToPath(new URL('../.env.example', import.meta.url))
const expected = renderEnvExample()

if (process.argv.includes('--check')) {
	const current = existsSync(target) ? readFileSync(target, 'utf8') : ''
	if (current !== expected) {
		console.error(
			'apps/api/.env.example is out of date. Run `pnpm --filter @faufil/api env:generate` and commit the result.',
		)
		process.exit(1)
	}
} else {
	writeFileSync(target, expected)
}
