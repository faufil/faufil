import { describe, expect, it } from 'vitest'

import { emitPushSource, pushSourceBus } from './push-source'
import type { DispatchLogEntry } from './resolve-recipients'

function received(run: () => void): DispatchLogEntry[] {
	const entries: DispatchLogEntry[] = []
	const handler = (entry: DispatchLogEntry) => entries.push(entry)
	pushSourceBus.emitter.on('entry', handler)
	run()
	pushSourceBus.emitter.off('entry', handler)
	return entries
}

const ALERT_ENTRY = {
	id: 'log-1',
	operationId: 'op-1',
	actorId: 'person',
	code: 'ALERT_ESCALATED',
	targetType: 'asset',
	targetId: 'asset-1',
	alertId: 'alert-1',
} as const

// The cause reaches the dispatcher, which picks the family from it.
describe('emitPushSource', () => {
	it("passes an Alerte's cause on", () => {
		const [entry] = received(() => emitPushSource({ ...ALERT_ENTRY, alertCause: 'sos' }))
		expect(entry).toMatchObject({ alertId: 'alert-1', alertCause: 'sos', level: '4' })
	})

	it('leaves it out when the writer gave none', () => {
		const [entry] = received(() => emitPushSource(ALERT_ENTRY))
		expect(entry).not.toHaveProperty('alertCause')
	})
})
