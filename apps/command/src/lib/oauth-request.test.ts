import { describe, expect, it } from 'vitest'

import { isOAuthRequestExpired, readOAuthRequest } from './oauth-request'

// What the authorization server puts on the login and consent pages' address.
const SIGNED =
	'?response_type=code&client_id=faufil-qgis&redirect_uri=http%3A%2F%2F127.0.0.1%3A4321%2Fcallback' +
	'&scope=operations%3Aread+layers%3Awrite+offline_access&state=s1&code_challenge=abc' +
	'&code_challenge_method=S256&exp=2000000000&ba_iat=1&ba_param=client_id&ba_param=scope&sig=XYZ'

describe('readOAuthRequest', () => {
	it('keeps the signed query exactly as received, and reads the permissions', () => {
		const request = readOAuthRequest(SIGNED)
		expect(request?.query).toBe(SIGNED.slice(1))
		expect(request?.clientId).toBe('faufil-qgis')
		expect(request?.permissions).toEqual(['operations:read', 'layers:write'])
		expect(request?.unknownScopes).toEqual([])
		expect(request?.expiresAt).toBe(2_000_000_000)
	})

	it('is null without a signature or a client', () => {
		expect(readOAuthRequest('?client_id=faufil-qgis&scope=layers%3Aread')).toBeNull()
		expect(readOAuthRequest('?sig=XYZ')).toBeNull()
		expect(readOAuthRequest('')).toBeNull()
	})

	it('sets apart a scope outside the closed list', () => {
		const request = readOAuthRequest('?client_id=a&scope=layers%3Aread+admin%3Aall&sig=x')
		expect(request?.permissions).toEqual(['layers:read'])
		expect(request?.unknownScopes).toEqual(['admin:all'])
	})

	it('is expired once `exp` has passed', () => {
		const request = readOAuthRequest('?client_id=a&exp=100&sig=x')
		if (!request) throw new Error('expected a request')
		expect(isOAuthRequestExpired(request, 99_000)).toBe(false)
		expect(isOAuthRequestExpired(request, 100_000)).toBe(true)
	})
})
