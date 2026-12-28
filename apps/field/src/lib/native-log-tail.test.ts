import {
	NATIVE_LOG_MAX_ENTRIES,
	NATIVE_LOG_SECTION_HEADER,
	buildNativeLogTail,
	composeUploadBody,
} from './native-log-tail'

const MAX_BYTES = 200_000

function lines(count: number, prefix = 'entry'): string {
	return Array.from({ length: count }, (_, index) => `${prefix} ${index}`).join('\n')
}

describe('buildNativeLogTail', () => {
	it('keeps 500 entries at most', () => {
		expect(NATIVE_LOG_MAX_ENTRIES).toBe(500)
	})

	it('keeps a short log whole', () => {
		expect(buildNativeLogTail('a\nb\nc', { maxBytes: MAX_BYTES })).toBe('a\nb\nc')
	})

	// The tail, not the head: the entries next to an incident are the recent ones.
	it('keeps the NEWEST entries when over the count cap', () => {
		const tail = buildNativeLogTail(lines(600), { maxEntries: 500, maxBytes: MAX_BYTES })

		const kept = tail.split('\n')
		expect(kept).toHaveLength(500)
		expect(kept[0]).toBe('entry 100')
		expect(kept.at(-1)).toBe('entry 599')
	})

	// The count cap alone cannot keep the promise — one native stack trace can be worth a
	// hundred ordinary lines, and the server rejects anything over its ceiling.
	it('also trims by bytes, so a few huge entries cannot blow the ceiling', () => {
		const huge = Array.from({ length: 10 }, (_, i) => `${i}:${'x'.repeat(1000)}`).join('\n')

		const tail = buildNativeLogTail(huge, { maxEntries: 500, maxBytes: 3000 })

		expect(new TextEncoder().encode(tail).length).toBeLessThanOrEqual(3000)
		// And it is the newest that survived.
		expect(tail.split('\n').at(-1)?.startsWith('9:')).toBe(true)
	})

	// Accented text is every line of a French log; a UTF-16 length is not a byte count.
	it('measures bytes, not UTF-16 length', () => {
		const accented = Array.from({ length: 50 }, () => 'é'.repeat(100)).join('\n')

		const tail = buildNativeLogTail(accented, { maxBytes: 1000 })

		expect(new TextEncoder().encode(tail).length).toBeLessThanOrEqual(1000)
	})

	it('returns nothing for an empty or blank log', () => {
		expect(buildNativeLogTail('', { maxBytes: MAX_BYTES })).toBe('')
		expect(buildNativeLogTail('\n\n   \n', { maxBytes: MAX_BYTES })).toBe('')
	})
})

describe('composeUploadBody', () => {
	it('appends the native tail under a header a human can spot', () => {
		const body = composeUploadBody('enriched', 'native line', MAX_BYTES)

		expect(body).toContain('enriched')
		expect(body).toContain(NATIVE_LOG_SECTION_HEADER)
		expect(body).toContain('native line')
	})

	it('sends the enriched log alone when there is no native log', () => {
		expect(composeUploadBody('enriched', '', MAX_BYTES)).toBe('enriched')
	})

	// The baseline must never pay for the extra: the watermark has already committed to
	// sending the enriched window, so a native tail that does not fit is simply dropped.
	it('drops the native tail rather than the enriched log when the budget is tight', () => {
		const enriched = 'e'.repeat(900)

		const body = composeUploadBody(enriched, lines(100), 1000)

		expect(body).toContain(enriched)
		expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(1000)
	})

	it('never exceeds the ceiling even with both logs large', () => {
		const body = composeUploadBody('e'.repeat(50_000), lines(5000, 'native'), MAX_BYTES)

		expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(MAX_BYTES)
	})
})
