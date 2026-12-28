#!/usr/bin/env node
// CI guard for the Docker images. Each Dockerfile copies the files that decide the
// dependencies, runs `pnpm install --filter "<app>..."`, and only then copies the code, so a
// code-only change keeps the install layer cached. The price is a list of workspace packages
// written by hand in each Dockerfile. A package added to an app's dependencies and forgotten
// there would only break the deploy; this script breaks CI instead.
//
// For each Dockerfile, the app is read from its install filter. Every workspace package the
// app depends on (transitively, `dependencies` and `devDependencies`) must have its
// package.json copied before the install and its folder copied after it.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..')

export const DOCKERFILES = [
	'apps/api/Dockerfile',
	'apps/command/Dockerfile',
	'apps/docs/Dockerfile',
]

const INSTALL_INPUTS = ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'patches']

/** Workspace packages as { name: { dir, deps } }, `deps` limited to workspace names. */
export function readWorkspace(root = REPO_ROOT) {
	const manifests = []
	for (const parent of ['apps', 'packages']) {
		for (const entry of readdirSync(path.join(root, parent), { withFileTypes: true })) {
			const file = path.join(root, parent, entry.name, 'package.json')
			if (entry.isDirectory() && existsSync(file)) {
				manifests.push({
					dir: `${parent}/${entry.name}`,
					json: JSON.parse(readFileSync(file, 'utf8')),
				})
			}
		}
	}
	const names = new Set(manifests.map((m) => m.json.name))
	return Object.fromEntries(
		manifests.map(({ dir, json }) => {
			const all = { ...json.dependencies, ...json.devDependencies }
			return [json.name, { dir, deps: Object.keys(all).filter((d) => names.has(d)) }]
		}),
	)
}

/** The app and every workspace package it reaches. */
export function closure(workspace, name) {
	const seen = new Set()
	const visit = (n) => {
		if (seen.has(n)) return
		seen.add(n)
		for (const d of workspace[n]?.deps ?? []) visit(d)
	}
	visit(name)
	return seen
}

/** `COPY` sources of one Dockerfile, split at its `pnpm install`. Flags are skipped. */
export function parseDockerfile(text) {
	const before = new Set()
	const after = new Set()
	let filter = null
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim()
		const install = line.match(/^RUN\s+pnpm install\b.*--filter\s+["']?([^"'\s]+)\.\.\.["']?/)
		if (install) {
			filter = install[1]
			continue
		}
		const copy = line.match(/^COPY\s+(.+)$/)
		if (!copy) continue
		const args = copy[1].split(/\s+/).filter((a) => !a.startsWith('--'))
		for (const src of args.slice(0, -1)) (filter ? after : before).add(src.replace(/\/$/, ''))
	}
	return { filter, before, after }
}

export function checkDockerfile(file, text, workspace) {
	const { filter, before, after } = parseDockerfile(text)
	if (!filter) return [`${file}: no \`RUN pnpm install ... --filter "<app>..."\` line`]
	if (!workspace[filter]) return [`${file}: --filter names ${filter}, not a workspace package`]
	const errors = []
	for (const input of INSTALL_INPUTS) {
		if (!before.has(input)) errors.push(`${file}: copy ${input} before pnpm install`)
	}
	for (const name of closure(workspace, filter)) {
		const { dir } = workspace[name]
		if (!before.has(`${dir}/package.json`)) {
			errors.push(`${file}: copy ${dir}/package.json before pnpm install (${filter} needs ${name})`)
		}
		if (!after.has(dir))
			errors.push(`${file}: copy ${dir} after pnpm install (${filter} needs ${name})`)
	}
	return errors
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const workspace = readWorkspace()
	const errors = DOCKERFILES.flatMap((file) =>
		checkDockerfile(file, readFileSync(path.join(REPO_ROOT, file), 'utf8'), workspace),
	)
	if (errors.length > 0) {
		for (const e of errors) console.error(e)
		process.exit(1)
	}
	console.log(`Dockerfiles list every workspace package they need (${DOCKERFILES.length} checked).`)
}
