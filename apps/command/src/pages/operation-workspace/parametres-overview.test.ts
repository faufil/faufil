import { describe, expect, it } from 'vitest'

import { participantsOf } from './parametres-overview'

const member = (userId: string, isPublicLinkService = false) => ({ userId, isPublicLinkService })

describe('participantsOf', () => {
	it('leaves out the service account of a public link', () => {
		expect(participantsOf([member('me'), member('link', true)])).toEqual([member('me')])
	})
})
