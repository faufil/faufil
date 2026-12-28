// The App Terrain's Sentry DSN comes from the build configuration, never
// from a tracked file. Resolution order: the `NAVIS_SENTRY_DSN` environment
// variable (CI / fastlane), then the gitignored `apps/field/sentry-dsn.local`
// (a one-line file, for a maintainer's own Xcode / Gradle builds). Neither ⇒ '' ⇒
// Sentry stays inactive (see src/lib/monitoring.ts).
const fs = require('node:fs')
const path = require('node:path')

function resolveSentryDsn() {
	const fromEnv = (process.env.NAVIS_SENTRY_DSN || '').trim()
	if (fromEnv) return fromEnv
	try {
		return fs.readFileSync(path.join(__dirname, 'sentry-dsn.local'), 'utf8').trim()
	} catch {
		return ''
	}
}

// Babel plugin: replaces `process.env.NAVIS_SENTRY_DSN` with the resolved value
// as a string literal, because a Metro bundle has no `process.env` at runtime.
function inlineSentryDsn({ types: t }) {
	const dsn = resolveSentryDsn()
	return {
		name: 'navis-inline-sentry-dsn',
		visitor: {
			MemberExpression(nodePath) {
				if (nodePath.matchesPattern('process.env.NAVIS_SENTRY_DSN')) {
					nodePath.replaceWith(t.stringLiteral(dsn))
				}
			},
		},
	}
}

module.exports = { resolveSentryDsn, inlineSentryDsn }
