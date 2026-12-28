import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts on purpose: vitest 2.x's config loader can't bundle
// vite.config.ts's ESM-only plugins wholesale (@tailwindcss/vite in particular — it
// has no bearing on component behavior under test and JSDOM has no CSS pipeline to
// feed it anyway). @vitejs/plugin-react is the one piece actually needed to render
// TSX in tests, so it's added here directly rather than importing vite.config.ts.
// `.mts` (not `.ts`) matters too: this package has no `"type": "module"`, and
// vitest's own config loader bundles a plain `.ts` config to CommonJS by default —
// which then fails to `require()` @vitejs/plugin-react's ESM-only build. The `.mts`
// extension forces the loader to treat this file as ESM up front.
//
// HelpTerm/HelpHint are this package's first components with real
// user-facing behavior (hover/focus/click triggers) worth testing in JSDOM, hence
// jsdom + @testing-library/react landing together with them. The `@/` alias mirrors
// vite.config.ts's own (not shared from it, for the same reason as above).
export default defineConfig({
	plugins: [react()],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src'),
		},
	},
	test: {
		environment: 'jsdom',
		setupFiles: ['./src/test-setup.ts'],
		exclude: ['e2e/**', 'node_modules/**'],
		// The CI runners share their server with the instance and with each other. The window
		// tests that type and click a lot take about 1 s on a free machine and 3 to 6 s there, so the 5 s
		// default failed five of them at random. A test that hangs still fails, only later.
		testTimeout: 20_000,
	},
})
