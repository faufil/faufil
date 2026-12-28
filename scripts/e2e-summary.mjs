#!/usr/bin/env node
// Summary of a Playwright run of the App Coordination, for the job page of the
// nightly workflow (e2e-command.yml). It reads the JSON report and prints Markdown: the
// counts, the duration, and the name of each failed or flaky test. A flaky test passed on
// its second attempt: the run stays green, and this list is where it shows.
//
// Usage: node scripts/e2e-summary.mjs <results.json>... >> "$GITHUB_STEP_SUMMARY"
// Several reports (the frame-timing project runs on its own) add up into one summary.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Every test of the report, with its file, its full title and its final status. */
function collectTests(suites, parents = []) {
	const tests = []
	for (const suite of suites ?? []) {
		const titles =
			suite.title && !suite.file?.endsWith(suite.title) ? [...parents, suite.title] : parents
		for (const spec of suite.specs ?? []) {
			for (const test of spec.tests ?? []) {
				tests.push({
					name: `${spec.file}:${spec.line} › ${[...titles, spec.title].join(' › ')}`,
					status: test.status,
				})
			}
		}
		tests.push(...collectTests(suite.suites, titles))
	}
	return tests
}

function minutes(ms) {
	const total = Math.round(ms / 1000)
	return `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')} s`
}

const COUNTS = ['expected', 'flaky', 'unexpected', 'skipped', 'duration']

/** One report out of several: counts and durations added, suites put end to end. */
export function mergeReports(reports) {
	const stats = Object.fromEntries(
		COUNTS.map((key) => [key, reports.reduce((sum, r) => sum + (r.stats?.[key] ?? 0), 0)]),
	)
	return { stats, suites: reports.flatMap((r) => r.suites ?? []) }
}

export function summarize(report) {
	const stats = report.stats ?? {}
	const tests = collectTests(report.suites)
	const failed = tests.filter((t) => t.status === 'unexpected')
	const flaky = tests.filter((t) => t.status === 'flaky')
	const lines = [
		'## E2E App Coordination',
		'',
		`${stats.expected ?? 0} passed, ${stats.flaky ?? 0} flaky, ${stats.unexpected ?? 0} failed, ${stats.skipped ?? 0} skipped, in ${minutes(stats.duration ?? 0)}.`,
	]
	for (const [title, list] of [
		['Failed', failed],
		['Flaky (passed on the second attempt)', flaky],
	]) {
		if (list.length === 0) continue
		lines.push('', `### ${title}`, '', ...list.map((t) => `- \`${t.name}\``))
	}
	return `${lines.join('\n')}\n`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const files = process.argv.slice(2)
	if (files.length === 0) {
		console.error('usage: node scripts/e2e-summary.mjs <results.json>...')
		process.exit(2)
	}
	const reports = files.map((file) => JSON.parse(readFileSync(file, 'utf8')))
	process.stdout.write(summarize(mergeReports(reports)))
}
