import { extractDeepLinkParam } from './deep-link-param'

describe('extractDeepLinkParam', () => {
	it('decodes a well-formed value', () => {
		expect(extractDeepLinkParam('faufil://join?id=abc123', 'id')).toEqual({
			status: 'ok',
			value: 'abc123',
		})
	})

	it('decodes a percent-encoded value', () => {
		expect(extractDeepLinkParam('faufil://join?id=a%20b', 'id')).toEqual({
			status: 'ok',
			value: 'a b',
		})
	})

	// This is the exact input that used to throw straight out of a bare
	// `decodeURIComponent` and crash the app.
	it('reports an invalid escape sequence as malformed instead of throwing', () => {
		expect(extractDeepLinkParam('faufil://join?id=%', 'id')).toEqual({ status: 'malformed' })
	})

	it('reports an empty value as malformed', () => {
		expect(extractDeepLinkParam('faufil://join?id=', 'id')).toEqual({ status: 'malformed' })
	})

	it('reports a missing param as malformed', () => {
		expect(extractDeepLinkParam('faufil://join', 'id')).toEqual({ status: 'malformed' })
	})

	it('reads the param when it is not first in the query string', () => {
		expect(extractDeepLinkParam('faufil://join?foo=bar&id=abc123', 'id')).toEqual({
			status: 'ok',
			value: 'abc123',
		})
	})
})
