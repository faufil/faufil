// The join link carries the server address when it isn't the project's own.
import { describe, expect, it } from 'vitest'

import { buildOperationJoinLinkUrl, parseOperationJoinLink } from './auth'

const ID = '01890a5d-ac96-774b-bcce-b302099a8057'

describe('buildOperationJoinLinkUrl', () => {
	it('keeps the link of the project server exactly as before', () => {
		const before = `https://field.faufil.org/join?id=${ID}`
		expect(buildOperationJoinLinkUrl(ID)).toBe(before)
		expect(buildOperationJoinLinkUrl(ID, null)).toBe(before)
		expect(buildOperationJoinLinkUrl(ID, 'https://api.faufil.app')).toBe(before)
		expect(buildOperationJoinLinkUrl(ID, 'https://api.faufil.app/')).toBe(before)
	})

	it('leaves out a loopback address, which no phone can reach', () => {
		const before = `https://field.faufil.org/join?id=${ID}`
		expect(buildOperationJoinLinkUrl(ID, 'http://localhost:3002')).toBe(before)
		expect(buildOperationJoinLinkUrl(ID, 'http://127.0.0.1:3002')).toBe(before)
		expect(buildOperationJoinLinkUrl(ID, 'http://[::1]:3002')).toBe(before)
	})

	it('adds another server after the #, with an & before it', () => {
		expect(buildOperationJoinLinkUrl(ID, 'https://api.secours-du-val.example')).toBe(
			`https://field.faufil.org/join?id=${ID}&#server=https%3A%2F%2Fapi.secours-du-val.example`,
		)
	})
})

describe('parseOperationJoinLink', () => {
	it('reads the link without an address', () => {
		expect(parseOperationJoinLink(`https://field.faufil.org/join?id=${ID}`)).toEqual({
			status: 'ok',
			joinLinkId: ID,
			serverUrl: null,
		})
	})

	it('reads the link with an address, round trip', () => {
		const url = buildOperationJoinLinkUrl(ID, 'https://api.secours-du-val.example:8443')
		expect(parseOperationJoinLink(url)).toEqual({
			status: 'ok',
			joinLinkId: ID,
			serverUrl: 'https://api.secours-du-val.example:8443',
		})
	})

	it('reads the custom scheme, with or without an address', () => {
		expect(parseOperationJoinLink(`faufil://join?id=${ID}`)).toEqual({
			status: 'ok',
			joinLinkId: ID,
			serverUrl: null,
		})
		expect(
			parseOperationJoinLink(`faufil://join?id=${ID}&#server=https%3A%2F%2Fa.example`),
		).toEqual({ status: 'ok', joinLinkId: ID, serverUrl: 'https://a.example' })
	})

	it('ignores a URL of another flow', () => {
		expect(parseOperationJoinLink('faufil://verify?token=abc')).toBeNull()
		expect(parseOperationJoinLink('https://field.faufil.org/verify?token=abc')).toBeNull()
		expect(parseOperationJoinLink('https://evil.example/join?id=abc')).toBeNull()
	})

	it('flags a missing or undecodable id', () => {
		expect(parseOperationJoinLink('faufil://join')).toEqual({ status: 'malformed' })
		expect(parseOperationJoinLink('faufil://join?id=')).toEqual({ status: 'malformed' })
		expect(parseOperationJoinLink('faufil://join?id=%')).toEqual({ status: 'malformed' })
		expect(parseOperationJoinLink('https://field.faufil.org/join#server=x')).toEqual({
			status: 'malformed',
		})
	})

	it('flags a badly encoded or empty address', () => {
		expect(parseOperationJoinLink(`faufil://join?id=${ID}&#server=%E0%A4%A`)).toEqual({
			status: 'malformed',
		})
		expect(parseOperationJoinLink(`faufil://join?id=${ID}&#server=`)).toEqual({
			status: 'malformed',
		})
	})
})
