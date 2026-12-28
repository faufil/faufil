import { describe, expect, it } from 'vitest'

import { assetThreadTarget, teamThreadTarget } from '../messages-panel-helpers'
import { decodeThreadSearch, encodeThreadSearch, messagesSearchSchema } from './phone-thread-search'

const ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'

describe('the open conversation in the address', () => {
	it('round-trips every kind of fil', () => {
		const organization = {
			targetType: 'organization' as const,
			targetOrganizationId: ID,
			targetTeamId: null,
			targetAssetId: null,
		}
		const broadcast = {
			...organization,
			targetType: 'operation' as const,
			targetOrganizationId: null,
		}
		for (const target of [assetThreadTarget(ID), teamThreadTarget(ID), organization, broadcast]) {
			expect(decodeThreadSearch(encodeThreadSearch(target))).toEqual(target)
		}
	})

	it('reads a malformed value as no open fil', () => {
		for (const value of [undefined, '', 'asset', 'asset.abc', `zone.${ID}`, `asset.${ID}.x`]) {
			expect(decodeThreadSearch(value)).toBeNull()
		}
	})

	it('drops a value that is not a string instead of failing the route', () => {
		expect(messagesSearchSchema.parse({ fil: 42 })).toEqual({ fil: undefined })
		expect(messagesSearchSchema.parse({})).toEqual({ fil: undefined })
	})
})
