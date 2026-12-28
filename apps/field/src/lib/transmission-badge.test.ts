import type { LiaisonStatus } from './liaison'
import { resolveTransmissionBadge } from './transmission-badge'

function badge(
	isPaused: boolean,
	hasKnownSend: boolean,
	hasSentSinceLaunch: boolean,
	liaisonStatus: LiaisonStatus,
) {
	return resolveTransmissionBadge({ isPaused, hasKnownSend, hasSentSinceLaunch, liaisonStatus })
}

describe('resolveTransmissionBadge', () => {
	it('is transmitting only when a send was accepted since launch and the Liaison holds', () => {
		expect(badge(false, true, true, 'established')).toBe('transmitting')
	})

	it('waits after a relaunch with a send read back from storage, never green', () => {
		expect(badge(false, true, false, 'established')).toBe('waiting')
	})

	it('waits when no send is known at all, even offline', () => {
		expect(badge(false, false, false, 'established')).toBe('waiting')
		expect(badge(false, false, false, 'lost')).toBe('waiting')
	})

	it('is stalled once the Liaison is lost and a send is known, stored or live', () => {
		// The Liaison flips to lost only after FAILURES_BEFORE_LOST cadences (liaison.ts).
		expect(badge(false, true, true, 'lost')).toBe('stalled')
		expect(badge(false, true, false, 'lost')).toBe('stalled')
	})

	it('is paused regardless of Liaison or history', () => {
		for (const liaisonStatus of ['established', 'lost'] as const) {
			for (const known of [true, false]) {
				for (const sinceLaunch of [true, false]) {
					expect(badge(true, known, sinceLaunch, liaisonStatus)).toBe('paused')
				}
			}
		}
	})
})
