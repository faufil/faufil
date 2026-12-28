// (needs-fixes) — Jest sets `NODE_ENV=test` on its own (undocumented
// but stable jest-cli behavior) before this file loads, distinguishing the
// test transform from Metro's real bundling.
const isTest = process.env.NODE_ENV === 'test'

// Inlines the Sentry DSN from the build configuration (see sentry-dsn.js).
// Skipped under Jest so tests can set `process.env.NAVIS_SENTRY_DSN` themselves.
const { inlineSentryDsn } = require('./sentry-dsn')

module.exports = {
	presets: ['module:@react-native/babel-preset'],
	// react-native-keyboard-controller's own hard peer dependency
	// (react-native-reanimated; since v4 the worklet transform lives in the
	// react-native-worklets package). Must stay last in the plugin
	// list, per its own docs. Skipped under Jest: both libraries are `jest.mock()`'d
	// wholesale (jest.setup.js) — their real, worklet-containing code is
	// never actually transformed under test, so this plugin's AST pass has
	// nothing to do there. Running it anyway meant every file `jest.config.js`'s
	// `transformIgnorePatterns: []` already forces through babel (a pnpm-layout
	// workaround, see that file's own comment — this ends up being most of
	// node_modules, not just our own source) paid its cost for no benefit,
	// which is what pushed CI's already-heavy full-transform test run over its
	// timeout. Metro's real bundle still gets it unconditionally.
	plugins: isTest ? [] : [inlineSentryDsn, 'react-native-worklets/plugin'],
}
