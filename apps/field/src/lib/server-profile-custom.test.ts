import { resolveProfile, shouldShowServerPicker } from './server-profile'
import {
	buildCustomProfile,
	fetchInstanceConfig,
	normalizeCustomAddress,
} from './server-profile-custom'

// "Mon serveur": an https instance that tells the app its own App PC origin and
// map style instead of the app guessing them.
describe('normalizeCustomAddress', () => {
	it('adds https to a bare host and drops a trailing slash', () => {
		expect(normalizeCustomAddress('navis.example.org/')).toBe('https://navis.example.org')
	})

	it('keeps an explicit port and never defaults one', () => {
		expect(normalizeCustomAddress('https://navis.example.org:8443')).toBe(
			'https://navis.example.org:8443',
		)
	})

	it('refuses plain http, an empty value and a path', () => {
		expect(normalizeCustomAddress('http://navis.example.org')).toBeNull()
		expect(normalizeCustomAddress('   ')).toBeNull()
		expect(normalizeCustomAddress('https://navis.example.org/api')).toBeNull()
	})
})

describe('buildCustomProfile', () => {
	it('sends the origin the instance announced, not the local dev one', () => {
		const profile = buildCustomProfile('navis.example.org', {
			webOrigin: 'https://app.example.org',
			mapStyleUrl: 'https://tiles.example.org/style.json',
		})

		expect(profile).toMatchObject({
			id: 'custom',
			apiUrl: 'https://navis.example.org',
			requestOrigin: 'https://app.example.org',
			mapStyleUrl: 'https://tiles.example.org/style.json',
		})
	})

	it('falls back to the public map style when the instance announces none', () => {
		const profile = buildCustomProfile('navis.example.org', {
			webOrigin: 'https://app.example.org',
			mapStyleUrl: null,
		})

		expect(profile.mapStyleUrl).toMatch(/^https:\/\//)
		expect(profile.mapStyleUrl).not.toContain(':8084')
	})

	it('resolves from a stored selection without any network call', () => {
		const profile = resolveProfile({
			profileId: 'custom',
			offgridAddress: '',
			localAddress: '',
			customAddress: 'https://navis.example.org',
			customWebOrigin: 'https://app.example.org',
			customMapStyleUrl: '',
		})

		expect(profile.id).toBe('custom')
		expect(profile.requestOrigin).toBe('https://app.example.org')
	})

	it('keeps the picker visible once the device is on it', () => {
		expect(shouldShowServerPicker('custom')).toBe(true)
	})
})

describe('fetchInstanceConfig', () => {
	const reply = (body: unknown, ok = true) =>
		jest.fn().mockResolvedValue({ ok, json: async () => body }) as unknown as typeof fetch

	it('returns what a Faufil API announces', async () => {
		const fetchImpl = reply({
			service: 'faufil',
			webOrigin: 'https://app.example.org',
			mapStyleUrl: null,
		})

		await expect(fetchInstanceConfig('navis.example.org', fetchImpl)).resolves.toEqual({
			ok: true,
			config: { webOrigin: 'https://app.example.org', mapStyleUrl: null },
		})
		expect(fetchImpl).toHaveBeenCalledWith(
			'https://navis.example.org/instance-config',
			expect.anything(),
		)
	})

	it('says "invalid-address" without any request for an http address', async () => {
		const fetchImpl = reply({})

		await expect(fetchInstanceConfig('http://navis.example.org', fetchImpl)).resolves.toEqual({
			ok: false,
			reason: 'invalid-address',
		})
		expect(fetchImpl).not.toHaveBeenCalled()
	})

	it('says "unreachable" when nothing answers', async () => {
		const fetchImpl = jest.fn().mockRejectedValue(new TypeError('Network request failed'))

		await expect(
			fetchInstanceConfig('navis.example.org', fetchImpl as unknown as typeof fetch),
		).resolves.toEqual({ ok: false, reason: 'unreachable' })
	})

	it('says "not-navis" for a server that answers with something else', async () => {
		await expect(
			fetchInstanceConfig('navis.example.org', reply({ hello: 'world' })),
		).resolves.toEqual({ ok: false, reason: 'not-navis' })
		// Only `faufil` is accepted: an API still announcing the old name is refused.
		await expect(
			fetchInstanceConfig(
				'navis.example.org',
				reply({ service: 'navis', webOrigin: 'https://app.example.org' }),
			),
		).resolves.toEqual({ ok: false, reason: 'not-navis' })
		await expect(fetchInstanceConfig('navis.example.org', reply({}, false))).resolves.toEqual({
			ok: false,
			reason: 'not-navis',
		})
		const html = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => {
				throw new SyntaxError('Unexpected token <')
			},
		})
		await expect(
			fetchInstanceConfig('navis.example.org', html as unknown as typeof fetch),
		).resolves.toEqual({ ok: false, reason: 'not-navis' })
	})
})
