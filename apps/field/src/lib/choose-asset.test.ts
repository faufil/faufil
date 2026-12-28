import {
	classifyJoinFailure,
	classifyListFailure,
	crewSummary,
	resolveNoAssetPrompt,
} from './choose-asset'

describe('resolveNoAssetPrompt', () => {
	it.each([
		['MEMBER', true, 'choose'],
		['ACTEUR', true, 'choose'],
		['ADMIN', true, 'choose'],
		['EDITOR', false, 'askCoordo'],
		['MEMBER', false, 'askCoordo'],
		['OBSERVER', true, 'none'],
		['OBSERVER', false, 'none'],
		[null, true, 'none'],
	] as const)('%s with self-service %s gets %s', (role, enabled, expected) => {
		expect(resolveNoAssetPrompt({ role, selfServiceAssetChangeEnabled: enabled })).toBe(expected)
	})

	it('waits for the Operation before offering the choice', () => {
		expect(resolveNoAssetPrompt({ role: 'MEMBER', selfServiceAssetChangeEnabled: undefined })).toBe(
			'askCoordo',
		)
	})
})

describe('crewSummary', () => {
	it.each([
		[[], null],
		[['Inès'], 'Inès'],
		[['Karim', 'Léa'], 'Karim, Léa'],
		[['Karim', 'Léa', 'Inès', 'Paul'], 'Karim, Léa +2'],
	])('%j reads %s', (names, expected) => {
		expect(crewSummary(names)).toBe(expected)
	})
})

describe('classifyJoinFailure', () => {
	it('reads a refused Moyen as no longer available', () => {
		const refused = {
			message: 'Asset is not available',
			data: { httpStatus: 400, code: 'BAD_REQUEST' },
		}
		expect(classifyJoinFailure(refused)).toBe('unavailable')
	})

	it('reads any other BAD_REQUEST (setting off, Moyen already held) as a failure', () => {
		for (const message of [
			'Self-service asset change is disabled for this Operation',
			'Already assigned to this Asset',
		]) {
			expect(classifyJoinFailure({ message, data: { httpStatus: 400, code: 'BAD_REQUEST' } })).toBe(
				'failed',
			)
		}
	})

	it('reads another refusal as a plain failure', () => {
		expect(classifyJoinFailure({ data: { httpStatus: 409, code: 'CONFLICT' } })).toBe('failed')
		expect(classifyJoinFailure({ data: { httpStatus: 403, code: 'FORBIDDEN' } })).toBe('failed')
	})

	it('reads a request that never landed as offline', () => {
		expect(classifyJoinFailure(new TypeError('Network request failed'))).toBe('offline')
	})
})

describe('classifyListFailure', () => {
	it('reads a list that never loaded as offline, any refusal as a failure', () => {
		expect(classifyListFailure(new TypeError('Network request failed'))).toBe('offline')
		expect(
			classifyListFailure({
				message: 'Asset is not available',
				data: { httpStatus: 400, code: 'BAD_REQUEST' },
			}),
		).toBe('failed')
	})
})
