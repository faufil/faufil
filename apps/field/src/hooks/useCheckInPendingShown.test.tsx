import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import type { OutboxEntry } from '../lib/poi-outbox'
import { CHECK_IN_PENDING_DELAY_MS, useCheckInPendingShown } from './useCheckInPendingShown'

const entry = (overrides: object = {}) =>
	({
		kind: 'solo-check-in',
		id: 'e1',
		operationId: 'op-1',
		soloOutingId: 'outing-1',
		capturedAt: 1,
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		...overrides,
	}) as unknown as OutboxEntry

let shown = false
function Probe({ queued, entries }: { queued: boolean; entries?: OutboxEntry[] }) {
	shown = useCheckInPendingShown(entries ?? (queued ? [entry()] : []), 'outing-1')
	return null
}

beforeEach(() => {
	jest.useFakeTimers()
	__resetLiaisonForTests()
	shown = false
})
afterEach(() => jest.useRealTimers())

describe('useCheckInPendingShown', () => {
	it('never shows a Check-in delivered within a second', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(<Probe queued />)
		})
		expect(shown).toBe(false)
		act(() => jest.advanceTimersByTime(1_000))
		expect(shown).toBe(false)
		act(() => renderer.update(<Probe queued={false} />))
		act(() => jest.advanceTimersByTime(CHECK_IN_PENDING_DELAY_MS))
		expect(shown).toBe(false)
	})

	it('shows after 3 s of waiting', () => {
		act(() => {
			TestRenderer.create(<Probe queued />)
		})
		act(() => jest.advanceTimersByTime(CHECK_IN_PENDING_DELAY_MS - 1))
		expect(shown).toBe(false)
		act(() => jest.advanceTimersByTime(1))
		expect(shown).toBe(true)
	})

	it('shows at once when the phone knows it has no network', () => {
		act(() => recordTransport(false))
		act(() => {
			TestRenderer.create(<Probe queued />)
		})
		expect(shown).toBe(true)
	})

	it('starts the wait again for the next Check-in', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(<Probe queued />)
		})
		act(() => jest.advanceTimersByTime(CHECK_IN_PENDING_DELAY_MS))
		act(() => renderer.update(<Probe queued={false} />))
		act(() => renderer.update(<Probe queued />))
		expect(shown).toBe(false)
	})
	it('ignores a refused Check-in and one from another Sortie', () => {
		act(() => recordTransport(false))
		act(() => {
			TestRenderer.create(
				<Probe
					queued={false}
					entries={[entry({ status: 'failed' }), entry({ soloOutingId: 'earlier' })]}
				/>,
			)
		})
		expect(shown).toBe(false)
	})
})
