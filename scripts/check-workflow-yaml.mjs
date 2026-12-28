#!/usr/bin/env node
// CI guard: doc-line-guard.yml once had an unquoted `Check for a Doc: `
// step name, which made the whole file unparsable YAML. GitHub never
// registered it as a workflow — it just recorded a 0-job run under the raw
// file path on every push, which looked like "not yet active" rather than
// "broken", and stayed that way for days. A run with zero jobs is a signal
// distinct from a red CI run and from a conflicting PR's absent checks; this
// script turns the underlying cause (unparsable YAML) into a loud CI failure
// instead of a silent one.
//
// It also reads the public repository's workflows (public-repo/): they
// never run here, so nothing else would notice them break.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..')
const WORKFLOWS_DIRS = ['.github/workflows', 'public-repo/.github/workflows']

const files = WORKFLOWS_DIRS.filter((dir) => existsSync(path.join(REPO_ROOT, dir))).flatMap((dir) =>
	readdirSync(path.join(REPO_ROOT, dir))
		.filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
		.map((f) => `${dir}/${f}`),
)

let failed = false
for (const file of files) {
	try {
		parse(readFileSync(path.join(REPO_ROOT, file), 'utf8'))
	} catch (error) {
		failed = true
		console.error(`✗ ${file} does not parse as YAML:\n  ${error.message}`)
	}
}

if (failed) {
	process.exit(1)
}

console.log(`✓ ${files.length} workflow file(s) parse as YAML`)
