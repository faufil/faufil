#!/usr/bin/env node
// Which test suites a pull request needs. Prints `server=`, `mobile=`,
// `backups=` and `fieldDeps=` for $GITHUB_OUTPUT, and `filters=` for `pnpm test`.
//
// A path that no area below knows makes the whole suite run: this list can only
// skip tests for files it names. A push to `main` never calls this script's rules.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const SERVER_PACKAGES = ['@faufil/shared', '@faufil/api', '@faufil/db']
// What both apps import. An App PC change keeps `@faufil/design-tokens` too: its
// `sync.test.ts` reads apps/command/src/index.css.
const COMMON = ['@faufil/domain', '@faufil/i18n', '@faufil/realtime', '@faufil/design-tokens']
const APP_SUITES = ['@faufil/command', '@faufil/field', ...COMMON, '@faufil/docs']
const ALL_PACKAGES = [...SERVER_PACKAGES, ...APP_SUITES]

// The areas a PR can touch without the server suites. `keeps` lists the suites that
// still run; `mobile` keeps the Android bundle. Nothing under apps/api, packages/shared
// or packages/db imports them. The locale files are the one exception (Alerte emails),
// left to the full run on `main`. No test of one app reads a file of the other, and no
// package test reads the root `scripts/` folder.
const AREAS = [
	{ rules: [/\.md$/, /^docs\//, /^apps\/docs\//], keeps: ['@faufil/docs'], mobile: false },
	{
		rules: [/^apps\/command\//],
		keeps: ['@faufil/command', ...COMMON, '@faufil/docs'],
		mobile: false,
	},
	{ rules: [/^apps\/field\//], keeps: ['@faufil/field', ...COMMON, '@faufil/docs'], mobile: true },
	// Both apps read the tokens and the locale files.
	{ rules: [/^packages\/design-tokens\//], keeps: APP_SUITES, mobile: true },
	{ rules: [/^packages\/i18n\/src\/locales\//], keeps: APP_SUITES, mobile: false },
	// `pnpm test:scripts` covers this folder, and always runs. This script and its test
	// decide what runs, so a change to them runs everything.
	{ rules: [/^scripts\/(?!ci-scope\.(test\.)?mjs$)/], keeps: [], mobile: false },
]

// The restic test of the backup sorting only reads infra/supervision.
const BACKUPS = [/^infra\/supervision\//, /^\.github\/workflows\/ci\.yml$/]

const matches = (rules, path) => rules.some((rule) => rule.test(path))
const areaOf = (path) => AREAS.find((area) => matches(area.rules, path))

export function scopeOf(paths) {
	const areas = paths.map(areaOf)
	const server = paths.length === 0 || areas.includes(undefined)
	const kept = new Set(server ? ALL_PACKAGES : areas.flatMap((area) => area.keeps))
	return {
		server,
		mobile: server || areas.some((area) => area.mobile),
		backups: paths.length === 0 || paths.some((path) => matches(BACKUPS, path)),
		skipped: ALL_PACKAGES.filter((name) => !kept.has(name)),
	}
}

// The App Terrain's dependencies, as pnpm resolved them: its `importers` entry in the
// lockfile. Autolinking only builds direct dependencies, and each resolved version is
// written there, so a lockfile change that leaves this block alone cannot change the
// native libraries of the Android build.
function fieldImporter(lockfile) {
	const start = lockfile.indexOf('\n  apps/field:\n')
	if (start === -1) return ''
	const end = lockfile.slice(start + 1).search(/\n {0,2}\S/)
	return end === -1 ? lockfile.slice(start) : lockfile.slice(start, start + 1 + end)
}

// Whether a PR changes the App Terrain's dependencies, so CI runs the Android codegen.
// `readLockfile(rev)` returns pnpm-lock.yaml at `HEAD^1` (base) or `HEAD`.
export function fieldDependenciesChanged(paths, readLockfile) {
	// react-native.config.js decides which libraries autolinking adds.
	const manifests = ['apps/field/package.json', 'apps/field/react-native.config.js']
	if (paths.length === 0 || manifests.some((path) => paths.includes(path))) return true
	if (!paths.includes('pnpm-lock.yaml')) return false
	return fieldImporter(readLockfile('HEAD^1')) !== fieldImporter(readLockfile('HEAD'))
}

function lockfileAt(rev) {
	try {
		return execFileSync('git', ['show', `${rev}:pnpm-lock.yaml`], {
			encoding: 'utf8',
			maxBuffer: 256 * 1024 * 1024,
		})
	} catch {
		return ''
	}
}

// The checkout is the merge commit of the PR: its first parent is the base branch, so
// this diff is exactly what the PR changes. `--no-renames` lists both ends of a move,
// and a deleted file is listed like any other.
export function changedPaths(cwd) {
	const diff = ['diff', '--name-only', '--no-renames', '-z', 'HEAD^1', 'HEAD']
	return execFileSync('git', diff, { cwd, encoding: 'utf8' }).split('\0').filter(Boolean)
}

function main() {
	const paths = process.env.GITHUB_EVENT_NAME === 'pull_request' ? changedPaths() : []
	const scope = scopeOf(paths)
	console.log(`server=${scope.server}`)
	console.log(`mobile=${scope.mobile}`)
	console.log(`backups=${scope.backups}`)
	console.log(`fieldDeps=${fieldDependenciesChanged(paths, lockfileAt)}`)
	console.log(`filters=${scope.skipped.map((name) => `--filter=!${name}`).join(' ')}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
