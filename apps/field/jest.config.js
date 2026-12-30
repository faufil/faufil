const preset = require('@react-native/jest-preset')

// Tests read the embedded help, generated from apps/docs and not committed.
require('./build-help-pages').buildHelpPages()

module.exports = {
	preset: '@react-native/jest-preset',
	// The preset's own transformIgnorePatterns assumes a flat node_modules
	// layout (`node_modules/react-native/...`) — pnpm nests real packages under
	// `node_modules/.pnpm/<name>@<version>/node_modules/<name>`, which that
	// regex never matches, so nothing under node_modules gets transformed at
	// all (including the preset's own setup file). Clearing it lets babel-jest
	// transform every matched file regardless of nesting depth.
	transformIgnorePatterns: [],
	// The preset's own transform only matches js/ts/tsx — some
	// dependencies (e.g. lucide-react-native) ship an ESM-only `.mjs` build
	// that the preset's RN-aware resolver picks over their CJS `main`, and an
	// untransformed `.mjs` trips over its own `export` syntax under Jest's
	// CommonJS runtime. Extend the preset's transform map (rather than
	// replace it) so the asset transformer entry survives.
	transform: {
		...preset.transform,
		'^.+\\.(js|mjs|ts|tsx)$': 'babel-jest',
	},
	// NetInfo is a native module: importing it at all throws under Jest ("you need
	// to mock the native module"). Its own shipped mock is the vendor's answer, wired once
	// here rather than per-suite: any screen that reaches connectivity awareness — MapScreen
	// today, more later — would otherwise fail for a reason that has nothing to do with it.
	setupFiles: [...(preset.setupFiles ?? []), '<rootDir>/jest.setup.js'],
	// On a loaded CI machine a test with no wait of its own passed 5 s; same 20 s as the App Coordination.
	testTimeout: 20_000,
	// The CI runner `navis-cloud` is also the production server. Left alone, Jest starts one
	// process per core (15 there, close to 1 GB each) and the machine runs out of memory.
	...(process.env.CI ? { maxWorkers: 3 } : {}),
}
