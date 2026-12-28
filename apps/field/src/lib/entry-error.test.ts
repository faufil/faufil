import {
	classifyEntryError,
	classifyMissingResource,
	entryErrorMessageKey,
	offersRetry,
} from './entry-error'

// A pure network failure and a genuinely revoked link produced the same screen
// across the whole entry path, sending users to their coordinator when a retry under
// better coverage was all they needed. These tests pin the four families apart.
describe('classifyEntryError — transport', () => {
	it('recognises React Native’s own network-failure wording', () => {
		expect(classifyEntryError({ error: { message: 'Network request failed' } })).toEqual({
			family: 'transport',
		})
	})

	it('recognises the fetch layer’s synthesised error', () => {
		expect(classifyEntryError({ error: { status: 500, statusText: 'Fetch Error' } })).toEqual({
			family: 'transport',
		})
	})

	it('treats a bare thrown rejection as transport — the request never landed', () => {
		expect(classifyEntryError({ error: new Error('boom') })).toEqual({ family: 'transport' })
	})

	// A 5xx is the server failing rather than refusing, so "retry" is still the right
	// advice — no fifth family needed for it.
	it('treats a server error as retryable rather than as a dead link', () => {
		expect(classifyEntryError({ status: 503 })).toEqual({ family: 'transport' })
	})

	// The safer default: sending someone to retry is recoverable, telling them their
	// link is dead sends them to their coordinator for nothing.
	it('defaults to transport when nothing is identifiable', () => {
		expect(classifyEntryError({})).toEqual({ family: 'transport' })
	})
})

describe('classifyEntryError — dead link', () => {
	it('reads the server’s own codes', () => {
		expect(classifyEntryError({ status: 403, code: 'INVALID_JOIN_LINK' })).toEqual({
			family: 'dead-link',
			code: 'INVALID_JOIN_LINK',
		})
		expect(classifyEntryError({ status: 403, code: 'OPERATION_CLOSED' })).toEqual({
			family: 'dead-link',
			code: 'OPERATION_CLOSED',
		})
	})

	it('falls back to the status when no code came back', () => {
		expect(classifyEntryError({ status: 404 })).toEqual({ family: 'dead-link' })
		expect(classifyEntryError({ status: 410 })).toEqual({ family: 'dead-link' })
	})
})

describe('classifyEntryError — input', () => {
	it('tells an invalid email from a missing name', () => {
		expect(classifyEntryError({ status: 400, code: 'INVALID_EMAIL' })).toEqual({
			family: 'input',
			code: 'INVALID_EMAIL',
		})
		expect(classifyEntryError({ status: 400, code: 'NAME_REQUIRED' })).toEqual({
			family: 'input',
			code: 'NAME_REQUIRED',
		})
	})

	it('still classifies a 400 with no code as input', () => {
		expect(classifyEntryError({ status: 400 })).toMatchObject({ family: 'input' })
	})
})

describe('classifyEntryError — rate limiting', () => {
	// Split out of `input` on purpose: the only useful advice is to wait, and a tester
	// who read "erreur" and retried immediately is what made the limit worse.
	it('recognises the status and the code', () => {
		expect(classifyEntryError({ status: 429 })).toEqual({ family: 'rate-limited' })
		expect(classifyEntryError({ status: 429, code: 'RATE_LIMITED' })).toEqual({
			family: 'rate-limited',
		})
	})

	it('outranks the other server families', () => {
		// A rate-limited response naming a link code is still, first, rate limiting.
		expect(classifyEntryError({ status: 429, code: 'INVALID_JOIN_LINK' })).toEqual({
			family: 'rate-limited',
		})
	})
})

describe('precedence', () => {
	// Nothing else can be trusted about a request that never completed — a synthesised
	// 500 from the fetch layer would otherwise read as a genuine server answer.
	it('puts transport ahead of any status the call site happened to carry', () => {
		expect(
			classifyEntryError({
				error: { message: 'Network request failed' },
				status: 403,
				code: 'INVALID_JOIN_LINK',
			}),
		).toEqual({ family: 'transport' })
	})
})

describe('classifyMissingResource', () => {
	// The join-link reads' only signal today is "no data". With no error to inspect,
	// the link really is the likely answer — but an error alongside it wins.
	it('reads a bare absence as a dead link', () => {
		expect(classifyMissingResource(undefined)).toEqual({ family: 'dead-link' })
		expect(classifyMissingResource(null)).toEqual({ family: 'dead-link' })
	})

	it('prefers an accompanying transport failure over the absence', () => {
		expect(classifyMissingResource({ message: 'Network request failed' })).toEqual({
			family: 'transport',
		})
	})
})

describe('what each family offers', () => {
	// Offering "Réessayer" on a dead link is what sent people retrying something that
	// could never succeed; offering it while rate-limited deepens the limit.
	it('offers a retry only for transport', () => {
		expect(offersRetry({ family: 'transport' })).toBe(true)
		expect(offersRetry({ family: 'dead-link' })).toBe(false)
		expect(offersRetry({ family: 'rate-limited' })).toBe(false)
		expect(offersRetry({ family: 'input' })).toBe(false)
		// No amount of retrying fixes a link that never decoded.
		expect(offersRetry({ family: 'malformed-link' })).toBe(false)
	})

	it('maps each family to its own message, refining input by code', () => {
		expect(entryErrorMessageKey({ family: 'transport' })).toBe('field.entryError.transport')
		expect(entryErrorMessageKey({ family: 'dead-link' })).toBe('field.entryError.deadLink')
		expect(entryErrorMessageKey({ family: 'rate-limited' })).toBe('field.entryError.rateLimited')
		expect(entryErrorMessageKey({ family: 'malformed-link' })).toBe(
			'field.entryError.malformedLink',
		)
		expect(entryErrorMessageKey({ family: 'input', code: 'INVALID_EMAIL' })).toBe(
			'field.entryError.invalidEmail',
		)
		expect(entryErrorMessageKey({ family: 'input', code: 'NAME_REQUIRED' })).toBe(
			'field.entryError.nameRequired',
		)
		expect(entryErrorMessageKey({ family: 'input' })).toBe('field.entryError.input')
	})
})
