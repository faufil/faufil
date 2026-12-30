import { describe, expect, it } from 'vitest'

import { EMPTY_DRAFT, restoreIntoDraft } from './message-draft-files'
import { newPendingSend, toSendInput } from './pending-send-files'

const DRONE = '11111111-1111-4111-8111-111111111111'
const VTT = '22222222-2222-4222-8222-222222222222'

describe('mentions sent then cancelled', () => {
	it('go out with the message, and come back ahead of what was typed since', () => {
		const target = {
			targetType: 'operation',
			targetOrganizationId: null,
			targetTeamId: null,
			targetAssetId: null,
		} as const
		const mentions = [{ assetId: DRONE, start: 0, length: 16 }]
		const pending = newPendingSend(
			target,
			{ text: '@Drone de veille', urgent: false, quote: null, mentions },
			'id-1',
		)
		expect(toSendInput(pending, 'op').mentions).toEqual(mentions)

		const later = {
			...EMPTY_DRAFT,
			text: '@VTT de liaison',
			mentions: [{ assetId: VTT, start: 0, length: 15 }],
		}
		const restored = restoreIntoDraft(later, { ...pending, replyTo: null })
		expect(restored.text).toBe('@Drone de veille\n@VTT de liaison')
		expect(restored.mentions).toEqual([...mentions, { assetId: VTT, start: 17, length: 15 }])
	})
})
