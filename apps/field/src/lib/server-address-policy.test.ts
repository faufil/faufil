import { enforceOffgridScheme, isLocalHost, isRefusedPlainHttp } from './server-address-policy'
import {
	type StoredServerSelection,
	buildOffgridProfile,
	canUseServerSelection,
	defaultSelection,
	resolveProfile,
} from './server-profile'

// The release APK allows plain HTTP to any host except the project's domains, so
// the "Boîtier local" profile must keep plain HTTP to the local network itself.
describe('isLocalHost', () => {
	it.each([
		['10.0.0.0'],
		['10.255.255.255'],
		['172.16.0.0'],
		['172.31.255.255'],
		['192.168.0.0'],
		['192.168.255.255'],
		['169.254.0.0'],
		['169.254.255.255'],
		['127.0.0.1'],
		['127.255.255.255'],
		['localhost'],
		['LOCALHOST'],
		['navis-box.local'],
	])('accepts %s', (host) => {
		expect(isLocalHost(host)).toBe(true)
	})

	it.each([
		['9.255.255.255'],
		['11.0.0.0'],
		['172.15.255.255'],
		['172.32.0.0'],
		['192.167.255.255'],
		['192.169.0.0'],
		['169.253.255.255'],
		['169.255.0.0'],
		['126.255.255.255'],
		['128.0.0.0'],
		['203.0.113.5'],
		['8.8.8.8'],
		['navis-box.lan'],
		['api.faufil.app'],
		['local'],
		['localhost.example.com'],
		['10.0.0'],
		['10.0.0.256'],
		// The URL parser would call the part before `#`, `?`, `@` or `/`, not the `.local` suffix.
		['evil.com#.local'],
		['evil.com?.local'],
		['10.0.0.1@evil.com'],
		['evil.com/.local'],
		['evil .local'],
		['.local'],
	])('refuses %s', (host) => {
		expect(isLocalHost(host)).toBe(false)
	})
})

describe('isRefusedPlainHttp', () => {
	it('refuses plain HTTP to a public host', () => {
		expect(isRefusedPlainHttp('http://203.0.113.5:3002')).toBe(true)
		expect(isRefusedPlainHttp('http://api.navis.earth:3002')).toBe(true)
	})

	it.each([
		['http://evil.com#.local:3002'],
		['http://evil.com?.local:3002'],
		['http://10.0.0.1@evil.com:3002'],
	])('refuses %s, whose real host is public', (apiUrl) => {
		expect(isRefusedPlainHttp(apiUrl)).toBe(true)
	})

	it('accepts plain HTTP to a local host, and HTTPS to any host', () => {
		expect(isRefusedPlainHttp('http://192.168.1.50:3002')).toBe(false)
		expect(isRefusedPlainHttp('https://203.0.113.5:3002')).toBe(false)
	})
})

describe('enforceOffgridScheme', () => {
	it('upgrades a public plain-HTTP address to HTTPS', () => {
		expect(enforceOffgridScheme('http://203.0.113.5:3002')).toBe('https://203.0.113.5:3002')
	})

	it('keeps a local plain-HTTP address', () => {
		expect(enforceOffgridScheme('http://10.0.0.4:3002')).toBe('http://10.0.0.4:3002')
	})
})

describe('the off-grid profile never calls a public host in plain HTTP', () => {
	it('refuses the selection in the picker, typed with or without a scheme', () => {
		expect(canUseServerSelection('offgrid', 'http://203.0.113.5')).toBe(false)
		expect(canUseServerSelection('offgrid', '203.0.113.5:3002')).toBe(false)
		expect(canUseServerSelection('offgrid', 'https://203.0.113.5')).toBe(true)
		expect(canUseServerSelection('offgrid', '172.20.0.9')).toBe(true)
	})

	it('refuses a public host disguised with a `.local` suffix', () => {
		expect(canUseServerSelection('offgrid', 'http://evil.com#.local')).toBe(false)
		expect(canUseServerSelection('offgrid', 'evil.com?.local')).toBe(false)
		expect(canUseServerSelection('offgrid', 'http://10.0.0.1@evil.com')).toBe(false)
		expect(canUseServerSelection('offgrid', 'navis-box.local')).toBe(true)
	})

	it('never builds a plain-HTTP profile for a disguised public host', () => {
		expect(buildOffgridProfile('http://evil.com#.local').apiUrl).toMatch(/^https:\/\//)
	})

	it('upgrades an address saved before the rule existed, API and tiles alike', () => {
		const saved: StoredServerSelection = {
			...defaultSelection(),
			profileId: 'offgrid',
			offgridAddress: 'http://203.0.113.5',
		}
		const profile = resolveProfile(saved)
		expect(profile.id).toBe('offgrid')
		expect(profile.apiUrl).toBe('https://203.0.113.5:3002')
		expect(profile.mapStyleUrl).toBe('https://203.0.113.5:8084/styles/basic-preview/style.json')
	})

	it('leaves a local box in plain HTTP', () => {
		expect(buildOffgridProfile('192.168.1.50').apiUrl).toBe('http://192.168.1.50:3002')
	})
})
