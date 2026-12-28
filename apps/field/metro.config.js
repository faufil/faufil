const path = require('node:path')
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config')

// pnpm workspaces use symlinks for `@faufil/*` deps, which Metro doesn't
// resolve by default — watch the monorepo root and turn symlink support on
// instead of hoisting node_modules (`shamefully-hoist`), which would break
// pnpm's strict isolation for the rest of the workspace.
const monorepoRoot = path.resolve(__dirname, '../..')

// The embedded help is rebuilt from apps/docs each time Metro starts, for the
// dev server and the release bundles alike (fastlane goes through Metro too). It is not
// committed: without this step the build has no help file and fails.
require('./build-help-pages').buildHelpPages()

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
// `watchFolders` pointe sur la racine du monorepo : sans filtre, Metro indexe
// aussi les worktrees locaux (`.<outil>/worktrees/`, des centaines de checkouts
// avec leurs node_modules = plusieurs millions de fichiers) et les artefacts de
// build. La file map dépasse alors le heap Node et la phase « Bundle React
// Native code and images » meurt en OOM (Abort trap: 6) pendant l'archive
// Release. Le vrai garde-fou est `.watchmanconfig` (le crawl n'énumère jamais
// ces dossiers) ; ce blockList couvre le crawler Node de repli.
const defaultConfig = getDefaultConfig(__dirname)

// Metro's transform cache is keyed on the babel config's *content*, not on
// the environment, so a changed DSN would keep serving the previously inlined
// value. Folding the DSN into the cache version invalidates it.
const { resolveSentryDsn } = require('./sentry-dsn')

const config = {
	cacheVersion: `navis-sentry:${resolveSentryDsn()}`,
	watchFolders: [monorepoRoot],
	resolver: {
		blockList: [
			defaultConfig.resolver.blockList,
			/\/\.[^/]+\/worktrees\/.*/,
			/\/\.git\/.*/,
			/\/\.turbo\/.*/,
			/\/apps\/field\/ios\/(build|Pods)\/.*/,
			/\/apps\/field\/android\/(\.gradle|build|app\/build)\/.*/,
		].flat(),
		unstable_enableSymlinks: true,
		nodeModulesPaths: [
			path.resolve(__dirname, 'node_modules'),
			path.resolve(monorepoRoot, 'node_modules'),
		],
	},
}

module.exports = mergeConfig(defaultConfig, config)
