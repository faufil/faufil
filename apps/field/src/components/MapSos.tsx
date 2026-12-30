import type { ReactNode } from 'react'

import type { SosApi } from '../hooks/useSos'
import type { SosHoldApi } from '../hooks/useSosHold'
import { MapSosSlot } from './MapSosSlot'

export interface MapSos {
	slot: ReactNode
	active: boolean // An SOS is up, from the press until it is lifted
}

// The SOS for the map's top row, absent (not greyed) when the Operation has it off.
export function mapSosOf(sos: SosApi, hold: SosHoldApi): MapSos | undefined {
	if (!sos.enabled) return undefined
	return { slot: <MapSosSlot sos={sos} hold={hold} />, active: sos.view.kind !== 'none' }
}
