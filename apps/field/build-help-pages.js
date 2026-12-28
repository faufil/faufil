const path = require('node:path')
const { execFileSync } = require('node:child_process')

// src/lib/help/help-pages.json is the help the app carries, generated from
// apps/docs and never committed. Metro, Jest and `typecheck` call this before reading it, so
// a changed page reaches the app at the next build or test run. It throws when a page
// cannot be rendered, and the build or the run stops.
const SCRIPT = path.resolve(__dirname, '../docs/scripts/field-help.mjs')

function buildHelpPages() {
	try {
		execFileSync(process.execPath, ['--no-warnings', SCRIPT], { stdio: 'inherit' })
	} catch {
		throw new Error(
			`The App Terrain's help (src/lib/help/help-pages.json) could not be built from apps/docs. Fix the page named above, then run: node ${path.relative(process.cwd(), SCRIPT)}`,
		)
	}
}

module.exports = { buildHelpPages }

if (require.main === module) buildHelpPages()
