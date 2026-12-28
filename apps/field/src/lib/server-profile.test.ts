import {
	buildLocalProfile,
	buildOffgridProfile,
	canUseServerSelection,
	normalizeServerAddress,
	shouldShowServerPicker,
} from './server-profile'

// The Local profile hard-coded `http://`, and the off-grid normalizer stripped
// whatever scheme the user typed and forced `http://` back on. Since the local API can
// be served over HTTPS (an opt-in mkcert setup), neither could reach it — and
// there was no way to say so, in code or in the UI.
describe('normalizeServerAddress', () => {
	describe('an explicitly typed scheme is kept', () => {
		it('keeps https', () => {
			expect(normalizeServerAddress('https://localhost:3002')).toBe('https://localhost:3002')
		})

		it('keeps http', () => {
			expect(normalizeServerAddress('http://10.0.2.2:3002')).toBe('http://10.0.2.2:3002')
		})

		it('keeps https and still supplies the default port', () => {
			expect(normalizeServerAddress('https://navis.lan')).toBe('https://navis.lan:3002')
		})
	})

	describe('no scheme means http, exactly as before', () => {
		it('defaults a bare host to http and the default port', () => {
			expect(normalizeServerAddress('192.168.1.50')).toBe('http://192.168.1.50:3002')
		})

		it('keeps an explicit port', () => {
			expect(normalizeServerAddress('192.168.1.50:8080')).toBe('http://192.168.1.50:8080')
		})

		it('trims surrounding whitespace', () => {
			expect(normalizeServerAddress('  192.168.1.50  ')).toBe('http://192.168.1.50:3002')
		})
	})

	// `10.0.2.2:3002` contains a colon but no scheme — the parse must not read the
	// leading octet as one, or the emulator's own host alias would break.
	it('does not mistake a host:port for a scheme', () => {
		expect(normalizeServerAddress('10.0.2.2:3002')).toBe('http://10.0.2.2:3002')
	})

	it('drops a trailing slash rather than baking it into the base URL', () => {
		expect(normalizeServerAddress('https://navis.lan:3002/')).toBe('https://navis.lan:3002')
	})
})

describe('buildLocalProfile', () => {
	it('falls back to the built-in default when no override is set', () => {
		// The original behaviour, which must survive untouched for every dev on plain
		// HTTP who configures nothing.
		expect(buildLocalProfile().apiUrl).toMatch(/^http:\/\/(localhost|10\.0\.2\.2):3002$/)
		expect(buildLocalProfile('').apiUrl).toBe(buildLocalProfile().apiUrl)
		expect(buildLocalProfile('   ').apiUrl).toBe(buildLocalProfile().apiUrl)
	})

	it('honours an HTTPS override', () => {
		expect(buildLocalProfile('https://localhost:3002').apiUrl).toBe('https://localhost:3002')
	})

	it('normalizes a bare override the same way as any other address', () => {
		expect(buildLocalProfile('10.0.2.2').apiUrl).toBe('http://10.0.2.2:3002')
	})
})

describe('buildOffgridProfile', () => {
	it('keeps an HTTPS address typed in full', () => {
		expect(buildOffgridProfile('https://192.168.1.50').apiUrl).toBe('https://192.168.1.50:3002')
	})

	it('still defaults a bare LAN address to http', () => {
		expect(buildOffgridProfile('192.168.1.50').apiUrl).toBe('http://192.168.1.50:3002')
	})
})

// An off-grid box has no internet on site, so `mapStyleUrl` must
// resolve to the box's own tileserver (docker-compose.yml, port 8084) instead of the
// public DEFAULT_STREETS_STYLE_URL every other profile falls back to, or the "Plan"
// basemap simply never loads on an actually off-grid deployment.
describe('buildOffgridProfile mapStyleUrl', () => {
	it('points at the box own tileserver, not the public default', () => {
		expect(buildOffgridProfile('192.168.1.50').mapStyleUrl).toBe(
			'http://192.168.1.50:8084/styles/basic-preview/style.json',
		)
	})

	it('reuses an explicit https scheme', () => {
		expect(buildOffgridProfile('https://192.168.1.50').mapStyleUrl).toBe(
			'https://192.168.1.50:8084/styles/basic-preview/style.json',
		)
	})

	it('reuses the host when the api port is overridden, not the api port itself', () => {
		expect(buildOffgridProfile('192.168.1.50:9000').mapStyleUrl).toBe(
			'http://192.168.1.50:8084/styles/basic-preview/style.json',
		)
	})

	it('resolves a bare hostname the same way as an IP', () => {
		expect(buildOffgridProfile('navis-box.local').mapStyleUrl).toBe(
			'http://navis-box.local:8084/styles/basic-preview/style.json',
		)
	})
})

describe('canUseServerSelection', () => {
	it('is usable for non-off-grid profiles regardless of the off-grid address field', () => {
		expect(canUseServerSelection('production', '')).toBe(true)
		expect(canUseServerSelection('local', '')).toBe(true)
	})

	it('requires a non-blank address for the off-grid profile', () => {
		expect(canUseServerSelection('offgrid', '')).toBe(false)
		expect(canUseServerSelection('offgrid', '   ')).toBe(false)
		expect(canUseServerSelection('offgrid', '192.168.1.50')).toBe(true)
	})
})

// The pill/picker's visibility predicate: invisible once there's nothing to
// choose and the crew is already on the default, visible the moment either stops
// being true. See the four cases the issue's own Testing Decisions call for.
describe('shouldShowServerPicker', () => {
	const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__

	afterEach(() => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = originalDev
	})

	it('is invisible with a single selectable entry and the selection on the default (a tester on Production)', () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = false
		expect(shouldShowServerPicker('production')).toBe(false)
	})

	it('is visible with a single selectable entry but the selection on a box (a tester configured off-grid)', () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = false
		expect(shouldShowServerPicker('offgrid')).toBe(true)
	})

	it('is visible with several selectable entries, regardless of the current selection', () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = true
		expect(shouldShowServerPicker('local')).toBe(true)
		expect(shouldShowServerPicker('production')).toBe(true)
	})

	it('stays visible in every debug-build combination (the dev workflow)', () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = true
		expect(shouldShowServerPicker('offgrid')).toBe(true)
	})
})
