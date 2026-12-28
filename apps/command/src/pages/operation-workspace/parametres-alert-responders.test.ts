import { describe, expect, it } from 'vitest'

import type { MemberRow } from './dialogs'
import { responderCandidates } from './parametres-alert-responders'

describe('responderCandidates', () => {
	const members = [
		{ userId: 'a', userName: 'Anne', role: 'ADMIN' },
		{ userId: 'b', userName: 'Bastien Oller', role: 'OBSERVER' },
		{ userId: 'c', userName: 'Céline', role: 'MEMBER' },
	] as MemberRow[]

	it('leaves out an Observateur and anyone already chosen', () => {
		expect(responderCandidates(members, new Set(['a']), '').map((m) => m.userId)).toEqual(['c'])
	})

	it('matches without case or accents', () => {
		expect(responderCandidates(members, new Set(), 'CELI').map((m) => m.userId)).toEqual(['c'])
	})
})
