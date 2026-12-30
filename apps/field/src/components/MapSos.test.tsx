import type { SosApi } from '../hooks/useSos'
import type { SosHoldApi } from '../hooks/useSosHold'
import { mapSosOf } from './MapSos'

const hold = {} as SosHoldApi

function sos(enabled: boolean, view: SosApi['view']): SosApi {
	return { enabled, view } as SosApi
}

describe('mapSosOf', () => {
	it('is absent when the Operation has the SOS off', () => {
		expect(mapSosOf(sos(false, { kind: 'queued' }), hold)).toBeUndefined()
	})

	it('says an SOS is up from the press until it is lifted, so the pill keeps the name', () => {
		expect(mapSosOf(sos(true, { kind: 'none' }), hold)?.active).toBe(false)
		expect(mapSosOf(sos(true, { kind: 'queued', attempts: 2 }), hold)?.active).toBe(true)
		expect(mapSosOf(sos(true, { kind: 'sent', alertId: 'a' }), hold)?.active).toBe(true)
	})
})
