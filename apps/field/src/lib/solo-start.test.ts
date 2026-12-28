import { NO_ACTIVE_ASSIGNMENT_MESSAGE } from '@faufil/domain'

import { classifySoloStartFailure, soloStartFailureKey, soloStartOffered } from './solo-start'

describe('classifySoloStartFailure', () => {
	it('keeps « try again with a network » when the server did not answer', () => {
		expect(classifySoloStartFailure(new TypeError('Network request failed'))).toBe('unreachable')
		expect(classifySoloStartFailure({ data: { httpStatus: 502 } })).toBe('unreachable')
		expect(soloStartFailureKey('unreachable')).toBe('field.soloOuting.startFailed')
	})

	it('says « no Moyen » when the server refused for that reason', () => {
		const error = {
			message: NO_ACTIVE_ASSIGNMENT_MESSAGE,
			data: { httpStatus: 403, code: 'FORBIDDEN' },
		}
		expect(classifySoloStartFailure(error)).toBe('no-asset')
		expect(soloStartFailureKey('no-asset')).toBe('field.soloOuting.startNoAsset')
	})

	it('says the start was refused for any other refusal', () => {
		expect(
			classifySoloStartFailure({
				message: 'Sorties en solo are off',
				data: { httpStatus: 412, code: 'PRECONDITION_FAILED' },
			}),
		).toBe('refused')
		expect(classifySoloStartFailure({ data: { httpStatus: 403, code: 'FORBIDDEN' } })).toBe(
			'refused',
		)
		expect(soloStartFailureKey('refused')).toBe('field.soloOuting.startRefused')
	})
})

describe('soloStartOffered', () => {
	const on = { soloOutingEnabled: true, status: 'ACTIVE' }

	it('follows the Operation', () => {
		expect(soloStartOffered(on, false)).toBe(true)
		expect(soloStartOffered({ ...on, soloOutingEnabled: false }, false)).toBe(false)
		expect(soloStartOffered({ ...on, status: 'CLOSED' }, false)).toBe(false)
		expect(soloStartOffered(undefined, false)).toBe(false)
	})

	it('is off once the server answered « no Moyen »', () => {
		expect(soloStartOffered(on, true)).toBe(false)
	})
})
