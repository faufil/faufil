#!/usr/bin/env node
// Size guard for pull requests, on `apps/**` and
// `packages/**` TypeScript:
// - a file tracked at the comparison base can't grow (`<=`, so shrinking never
//   requires anything);
// - a new file stays under a flat threshold;
// - the PR as a whole adds a bounded number of lines (tests, e2e, migrations and
//   locales aside).
// Each exception is carried by the PR that needs it, as a `Taille:` line in its
// description (`PR_BODY`), so there is no shared list to conflict on or prune.
//
// The comparison base is resolved against git itself rather than a committed
// snapshot, so a file this PR never touches can't fail.
//
// Deliberately reads the repo's own tracked-file list (`git ls-files`) rather
// than walking the filesystem: that's what already keeps build artifacts
// (node_modules, dist, .turbo, .expo, coverage — see .gitignore) out of scope
// for free. The remaining exclusions (migrations, native app trees, locale
// files) are read straight from Biome's own `files.ignore` rather than
// duplicated here.
//
// Run locally: `node scripts/check-file-size.mjs`, with `PR_BODY` set if the
// description already carries exceptions.

import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..')
const DEFAULT_THRESHOLD = 600
const TEST_FILE_THRESHOLD = 1000
const PR_ADDITIONS_THRESHOLD = 600

// biome.json's `files.ignore` doesn't list `packages/i18n/src/locales` (it has no
// need to — Biome only lints code, not generated locale data), but the size guard wants it
// out of scope here too, so it's added on top rather than expected from biome.json.
const EXTRA_EXCLUDED_PREFIXES = ['packages/i18n/src/locales/']

// `[ \t]` rather than `\s`: `\s` crosses newlines, which would let the next
// paragraph stand in for a missing reason.
const SIZE_LINE_PATTERN = /^\**Taille:\**[ \t]*(.+?)[ \t]*:[ \t]*(\S.*)$/gim

// stderr is deliberately not inherited: several call sites (countLinesAtRef,
// resolveBaseRef) treat a failing git invocation as an expected outcome (a
// new file, a missing local branch) and report it in their own words — git's
// own "fatal: ..." would otherwise print straight to the terminal on every
// single new file in a PR, reading as an error when it isn't one.
function git(args) {
	return execFileSync('git', args, {
		cwd: REPO_ROOT,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore'],
	})
}

function loadBiomeIgnorePatterns() {
	const biomeConfig = JSON.parse(readFileSync(path.join(REPO_ROOT, 'biome.json'), 'utf8'))
	return biomeConfig.files?.ignore ?? []
}

// Biome's ignore entries are a mix of bare names ("migrations", "node_modules" —
// exclude that path segment anywhere) and slash-qualified paths ("apps/field/ios" —
// exclude that subtree specifically). `git ls-files` already keeps gitignored
// entries (node_modules, dist, .turbo, .expo, coverage) out of the picture, so only
// the rest ever matters here (migrations, apps/field/ios, apps/field/android).
function isExcluded(file, biomeIgnorePatterns) {
	if (EXTRA_EXCLUDED_PREFIXES.some((prefix) => file.startsWith(prefix))) return true
	return biomeIgnorePatterns.some((pattern) =>
		pattern.includes('/') ? file.startsWith(`${pattern}/`) : file.split('/').includes(pattern),
	)
}

function listCandidateFiles(biomeIgnorePatterns) {
	const out = git([
		'ls-files',
		'--',
		'apps/**/*.ts',
		'apps/**/*.tsx',
		'packages/**/*.ts',
		'packages/**/*.tsx',
	])
	return out
		.split('\n')
		.filter(Boolean)
		.filter((file) => !isExcluded(file, biomeIgnorePatterns))
		.sort()
}

function isTestFile(file) {
	return /\.(test|spec)\.tsx?$/.test(file)
}

// Matches `wc -l`: counts newline characters, so a file without a trailing
// newline doesn't get one extra "line" from a trailing empty string.
function countLinesInContent(content) {
	let count = 0
	for (let i = 0; i < content.length; i++) {
		if (content[i] === '\n') count++
	}
	return count
}

function countLines(file) {
	return countLinesInContent(readFileSync(path.join(REPO_ROOT, file), 'utf8'))
}

// Reads a file's line count as it stood at a given ref, without checking it
// out. Returns null if the path didn't exist at that ref (new file, or the
// far side of a rename this run doesn't already know about).
function countLinesAtRef(ref, file) {
	try {
		return countLinesInContent(git(['show', `${ref}:${file}`]))
	} catch {
		return null
	}
}

// The merge-base of the PR's base branch and HEAD (`origin/main` locally), so a
// PR is judged against what it actually branched from.
function resolveBaseRef() {
	const baseBranch = process.env.GITHUB_BASE_REF || 'main'
	try {
		return git(['merge-base', `origin/${baseBranch}`, 'HEAD']).trim()
	} catch (error) {
		if (process.env.GITHUB_ACTIONS === 'true') throw error
		console.warn(
			'check-file-size: could not resolve origin/main locally — falling back to the flat\n' +
				'threshold for every file, PR size unchecked. Run `git fetch origin main`.',
		)
		return null
	}
}

// A file renamed since the base (with or without content changes) must be
// compared against its *old* path's base line count, not treated as new —
// otherwise a plain rename would be held to the flat threshold instead of
// its actual history. `-M` is git's default rename-detection threshold.
function loadRenameAndAddInfo(baseRef) {
	const renameFrom = new Map() // new path -> old path
	const added = new Set() // paths that are genuinely new at HEAD
	const out = git(['diff', '--name-status', '-M', `${baseRef}..HEAD`])
	for (const line of out.split('\n').filter(Boolean)) {
		const parts = line.split('\t')
		const status = parts[0]
		if (status.startsWith('R')) {
			const [, oldPath, newPath] = parts
			renameFrom.set(newPath, oldPath)
		} else if (status === 'A') {
			added.add(parts[1])
		}
	}
	return { renameFrom, added }
}

function measureFiles(files, baseRef) {
	const { renameFrom, added } = baseRef
		? loadRenameAndAddInfo(baseRef)
		: { renameFrom: new Map(), added: new Set() }
	return files.map((file) => ({
		file,
		lines: countLines(file),
		baseLines:
			baseRef && !added.has(file) ? countLinesAtRef(baseRef, renameFrom.get(file) ?? file) : null,
	}))
}

// Exceptions read from the PR description: path (or `PR`) -> reason. HTML
// comments are dropped first, or the PR template's examples would count.
export function parseSizeLines(body) {
	// An unclosed comment hides the rest of the body on GitHub, so it does here too.
	const visible = body.replace(/<!--[\s\S]*?(-->|$)/g, '')
	const exceptions = new Map()
	for (const [, rawTarget, reason] of visible.matchAll(SIZE_LINE_PATTERN)) {
		const target = rawTarget.replaceAll('`', '')
		exceptions.set(target.toUpperCase() === 'PR' ? 'PR' : target, reason.trim())
	}
	return exceptions
}

export function findSizeViolations(measures) {
	return measures
		.map((measure) => ({
			...measure,
			limit:
				measure.baseLines ?? (isTestFile(measure.file) ? TEST_FILE_THRESHOLD : DEFAULT_THRESHOLD),
		}))
		.filter((measure) => measure.lines > measure.limit)
}

function countsTowardPullRequest(file, biomeIgnorePatterns) {
	return (
		/^(apps|packages)\/.*\.tsx?$/.test(file) &&
		!isTestFile(file) &&
		!file.split('/').includes('e2e') &&
		!isExcluded(file, biomeIgnorePatterns)
	)
}

// Reads `git diff --numstat -z`: `added\tdeleted\tpath` records, except that a
// rename leaves the path empty and sends the old and new paths as the next fields.
export function countPullRequestAdditions(numstat, biomeIgnorePatterns) {
	const fields = numstat.split('\0')
	let total = 0
	for (let i = 0; i < fields.length; i++) {
		const [added, deleted, inlinePath] = fields[i].split('\t')
		if (deleted === undefined) continue
		let file = inlinePath
		if (file === '') {
			i += 2
			file = fields[i]
		}
		if (added !== '-' && countsTowardPullRequest(file, biomeIgnorePatterns)) total += Number(added)
	}
	return total
}

export function judge(violations, additions, exceptions) {
	const prTooBig = additions > PR_ADDITIONS_THRESHOLD
	const needed = new Set(violations.map((v) => v.file))
	if (prTooBig) needed.add('PR')
	return {
		files: violations.filter((v) => !exceptions.has(v.file)),
		prTooBig: prTooBig && !exceptions.has('PR'),
		unused: [...exceptions.keys()].filter((target) => !needed.has(target)),
	}
}

function reportFile({ file, lines, limit, baseLines }) {
	console.error(file)
	console.error(
		baseLines === null
			? `  ${lines} lines, new file (default threshold ${limit})`
			: `  ${lines} lines, up from ${baseLines} at the comparison base (+${lines - limit})`,
	)
	console.error(`  To accept it, add to the PR description: Taille: ${file} : <reason>\n`)
}

function reportFailure({ files, prTooBig }, additions) {
	for (const violation of files) reportFile(violation)
	if (files.length > 0) {
		console.error(
			'A file can no longer grow. Extract what you are adding into its own module\n' +
				'(see apps/command/src/lib/ for the house pattern: pure function + its test).\n' +
				'Only a genuinely indivisible addition justifies a `Taille:` line.\n',
		)
	}
	if (prTooBig) {
		console.error(
			`This PR adds ${additions} lines of code (limit ${PR_ADDITIONS_THRESHOLD}; tests, e2e,\nmigrations and locales excluded). Split it, or add to the PR description:\n  Taille: PR : <reason>`,
		)
	}
}

function check() {
	const biomeIgnorePatterns = loadBiomeIgnorePatterns()
	const files = listCandidateFiles(biomeIgnorePatterns)
	const baseRef = resolveBaseRef()
	const additions = baseRef
		? countPullRequestAdditions(
				// `--text`: a file git deems binary (NUL byte, `-diff` attribute) would
				// otherwise count as no added lines.
				git(['diff', '--numstat', '--text', '-z', '-M', `${baseRef}..HEAD`]),
				biomeIgnorePatterns,
			)
		: 0
	const violations = findSizeViolations(measureFiles(files, baseRef))
	const verdict = judge(violations, additions, parseSizeLines(process.env.PR_BODY ?? ''))

	for (const target of verdict.unused) {
		console.warn(`check-file-size: ignored "Taille: ${target}", nothing to except there.`)
	}

	if (verdict.files.length === 0 && !verdict.prTooBig) {
		console.log(`check-file-size: OK (${files.length} files tracked, PR adds ${additions} lines)`)
		return
	}

	reportFailure(verdict, additions)
	process.exitCode = 1
}

// Run only as a script, so the tests can import the pure functions above.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) check()
