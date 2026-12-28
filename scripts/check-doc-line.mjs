#!/usr/bin/env node
// CI guard for the Doc: line on every PR: the site under
// apps/docs drifted five weeks behind shipped ADRs because nothing
// forced a page update to land in the same commit as the behavior it
// describes. This checks the PR body, never the linked issue — the body is
// what CI can see without another API call, and the surface the author can
// still correct at the moment it fails (planner/SKILL.md §3).
//
// Same idiom as check-file-size.mjs / check-field-design-system.mjs: a small
// dedicated script rather than a generic Action, because the two things it
// checks (a line's presence, and whether its named paths are in the diff)
// aren't expressible with an off-the-shelf PR-body linter.

import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..')

// Matches "Doc: <value>", optionally bolded ("**Doc:**"), same rank as the
// existing Touches:/Blocked by: lines of the PR template.
const DOC_LINE_PATTERN = /^\**Doc:\**\s*(.+)$/im

// A PR touching only these has nothing else to declare a Doc: impact for
// (the rule: "une PR qui ne fait que de la doc
// n'a pas à déclarer sa doc"). Scoped exactly to what that rule names —
// not every documentation-shaped path in the repo: a PR that only edits
// tooling still ships a process/automation change, so it still has to say
// `Doc: aucune` explicitly rather than being silently exempted.
const EXEMPT_PREFIXES = ['docs/', 'apps/docs/']

// The site is published in French and English: a French page named on the
// Doc: line ships with its English version in the same diff. Hidden folders
// (`_…`) are not published, so they have no twin to keep in step.
const FR_PAGES = 'apps/docs/docs/'
const EN_PAGES = 'apps/docs/i18n/en/docusaurus-plugin-content-docs/current/'

function englishTwin(p) {
	if (!p.startsWith(FR_PAGES) || p.split('/').some((segment) => segment.startsWith('_'))) return []
	return [EN_PAGES + p.slice(FR_PAGES.length)]
}

function git(args) {
	return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' }).trim()
}

// Same base-ref idiom as check-file-size.mjs's resolveBaseRef: the
// merge-base of the PR's own base branch and HEAD, so a PR is judged
// against what it actually branched from.
function changedFiles() {
	const baseBranch = process.env.GITHUB_BASE_REF
	if (!baseBranch) {
		throw new Error('GITHUB_BASE_REF is unset — this check only runs on pull_request events.')
	}
	const baseRef = git(['merge-base', `origin/${baseBranch}`, 'HEAD'])
	return git(['diff', '--name-only', `${baseRef}..HEAD`])
		.split('\n')
		.filter(Boolean)
}

function fail(message) {
	console.error(message)
	process.exitCode = 1
}

function check() {
	const files = changedFiles()

	if (files.length > 0 && files.every((f) => EXEMPT_PREFIXES.some((p) => f.startsWith(p)))) {
		console.log('check-doc-line: OK (documentation-only PR, exempt)')
		return
	}

	const body = process.env.PR_BODY ?? ''
	const match = body.match(DOC_LINE_PATTERN)

	if (!match) {
		fail(
			'No `Doc:` line found in the PR body.\n\n' +
				'Add one line naming the apps/docs page(s) this PR changes the user-visible\n' +
				'behavior for:\n\n' +
				'  Doc: apps/docs/docs/app-coordination/balises.md\n\n' +
				'Several pages: comma-separate them. Nothing to document: `Doc: aucune` — a\n' +
				'required, valid answer, not a gap.',
		)
		return
	}

	const value = match[1].trim()
	if (/^aucune$/i.test(value)) {
		console.log('check-doc-line: OK (Doc: aucune)')
		return
	}

	const namedPaths = value
		.split(',')
		.map((p) => p.trim())
		.filter(Boolean)
	const required = namedPaths.flatMap((p) => [p, ...englishTwin(p)])
	const untouched = required.filter((p) => !files.some((f) => f === p || f.startsWith(`${p}/`)))

	if (untouched.length > 0) {
		const pronoun = untouched.length > 1 ? 'them' : 'it'
		fail(
			`The Doc: line names ${untouched.join(', ')}, but this PR's diff never touches ${pronoun}.\n\nEither update the named page(s) in this PR (a French page under ${FR_PAGES} and its English version under ${EN_PAGES}), or correct the line to \`Doc: aucune\`.`,
		)
		return
	}

	console.log(`check-doc-line: OK (Doc: ${value})`)
}

check()
