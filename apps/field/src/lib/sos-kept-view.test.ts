import type { OutboxEntry } from './poi-outbox'
import { resolveKeptSosView, sosBannerDetails } from './sos-kept-view'

const OP = '11111111-1111-4111-8111-111111111111'
const own = { operationId: OP, alertId: 'a1', acknowledged: false, savedAt: 1 }
const queued = {
	kind: 'sos-raise',
	id: 'entry-1',
	operationId: OP,
	createdAt: 1,
	status: 'pending',
	attempts: 0,
} as OutboxEntry

describe('resolveKeptSosView', () => {
	it('shows the kept SOS as unconfirmed while the server has not answered', () => {
		expect(resolveKeptSosView(undefined, [], OP, own)).toEqual({
			kind: 'sent',
			alertId: 'a1',
			unconfirmed: true,
		})
		expect(resolveKeptSosView(undefined, [], OP, { ...own, acknowledged: true })).toEqual({
			kind: 'acknowledged',
			alertId: 'a1',
			unconfirmed: true,
		})
	})

	it('lets the server answer win: no SOS there, none on screen', () => {
		expect(resolveKeptSosView([], [], OP, own)).toEqual({ kind: 'none' })
	})

	it('says queued for a new press still waiting, rather than the kept one', () => {
		expect(resolveKeptSosView(undefined, [queued], OP, own)).toMatchObject({ kind: 'queued' })
	})

	it("ignores another Operation's kept SOS, and is none with nothing kept", () => {
		expect(resolveKeptSosView(undefined, [], OP, { ...own, operationId: 'other' })).toEqual({
			kind: 'none',
		})
		expect(resolveKeptSosView(undefined, [], OP, null)).toEqual({ kind: 'none' })
	})
})

describe('sosBannerDetails', () => {
	it('notes a SOS read from the phone, and the failed lift first', () => {
		const kept = { kind: 'sent', alertId: 'a1', unconfirmed: true } as const
		expect(sosBannerDetails(kept, false)).toEqual({ alertId: 'a1', note: 'unconfirmed' })
		expect(sosBannerDetails(kept, true)).toEqual({ alertId: 'a1', note: 'liftFailed' })
		expect(sosBannerDetails({ kind: 'sent', alertId: 'a1' }, false)).toEqual({
			alertId: 'a1',
			note: null,
		})
		expect(sosBannerDetails({ kind: 'queued' }, false)).toEqual({ alertId: null, note: null })
	})
})
