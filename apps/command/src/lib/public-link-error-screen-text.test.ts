import { describe, expect, it } from 'vitest'

import { publicLinkErrorScreenText } from './public-link-error-screen-text'

describe('publicLinkErrorScreenText', () => {
	it('gives OPERATION_CLOSED its own copy', () => {
		expect(publicLinkErrorScreenText('OPERATION_CLOSED')).toEqual({
			title: 'publicOperation.operationClosedTitle',
			body: 'publicOperation.operationClosedBody',
		})
	})

	it('gives SIGNED_IN its own copy', () => {
		expect(publicLinkErrorScreenText('SIGNED_IN')).toEqual({
			title: 'publicOperation.signedInTitle',
			body: 'publicOperation.signedInBody',
		})
	})

	it('gives NETWORK_ERROR its own copy, distinct from the generic invalid-link screen', () => {
		expect(publicLinkErrorScreenText('NETWORK_ERROR')).toEqual({
			title: 'publicOperation.loadErrorTitle',
			body: 'publicOperation.loadErrorBody',
		})
	})

	it.each(['INVALID_LINK', 'RATE_LIMITED', 'EXCHANGE_FAILED'] as const)(
		'falls back to the generic invalid-link screen for %s',
		(code) => {
			expect(publicLinkErrorScreenText(code)).toEqual({
				title: 'publicOperation.invalidLinkTitle',
				body: 'publicOperation.invalidLinkBody',
			})
		},
	)
})
