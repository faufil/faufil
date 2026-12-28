import { useCallback, useEffect, useRef, useState } from 'react'
import { Vibration } from 'react-native'

import type { SosButtonFrame } from '../components/SosButton'
import type { SubmitOutcome } from './useFieldOutbox'

// A SOS is never triggered by a brush: it takes a 3 second hold.
export const SOS_HOLD_MS = 3_000
// How long « SOS non envoyé » stays after an early release, and the red screen once the fate
// of the SOS is known.
export const SOS_ABORTED_MS = 2_000
export const SOS_SENT_MS = 3_000
// A request that hangs must not hold the screen for ever: the banner takes over.
export const SOS_SENDING_MAX_MS = 10_000

// What the server has of the SOS just triggered: never « sent » before it does.
export type SosDelivery = 'queued' | 'sent' | 'refused'
// `sending` until the request answers: neither « sent » nor « no network » is known yet.
export type SosScreenState = SosDelivery | 'sending'

export function deliveryOf(outcome: SubmitOutcome): SosDelivery {
	if (outcome.kind === 'gave-up' || (outcome.kind === 'queued' && !outcome.accepted)) {
		return 'refused'
	}
	return outcome.kind
}

export type SosHoldPhase =
	| { kind: 'idle' }
	| { kind: 'holding'; secondsLeft: number }
	| { kind: 'aborted' }
	| { kind: 'triggered'; delivery: SosScreenState }

export interface SosHoldApi {
	phase: SosHoldPhase
	press: () => void
	release: () => void
	buttonFrame: SosButtonFrame | null
	measure: (frame: SosButtonFrame) => void
}

// The timers of the gesture live here, above the button: the red screen outlives the button,
// which goes away as soon as the SOS exists. They are our own rather than `onLongPress`,
// which a finger drifting by a few points silently cancels.
export function useSosHold(raise: () => Promise<SosDelivery>): SosHoldApi {
	const [phase, setPhase] = useState<SosHoldPhase>({ kind: 'idle' })
	const timers = useRef<Array<ReturnType<typeof setTimeout>>>([])
	const holding = useRef(false)
	const [buttonFrame, measure] = useState<SosButtonFrame | null>(null)

	const clear = useCallback(() => {
		for (const timer of timers.current) clearTimeout(timer)
		timers.current = []
	}, [])
	useEffect(() => clear, [clear])

	const later = useCallback((ms: number, run: () => void) => {
		timers.current.push(setTimeout(run, ms))
	}, [])

	const trigger = useCallback(() => {
		holding.current = false
		clear()
		Vibration.vibrate()
		setPhase({ kind: 'triggered', delivery: 'sending' })
		const close = () => setPhase({ kind: 'idle' })
		later(SOS_SENDING_MAX_MS, close)
		void raise().then((delivery) => {
			clear()
			later(SOS_SENT_MS, close)
			setPhase({ kind: 'triggered', delivery })
		})
	}, [clear, later, raise])

	const press = useCallback(() => {
		clear()
		holding.current = true
		const seconds = SOS_HOLD_MS / 1000
		setPhase({ kind: 'holding', secondsLeft: seconds })
		for (let elapsed = 1; elapsed < seconds; elapsed++) {
			later(elapsed * 1000, () => setPhase({ kind: 'holding', secondsLeft: seconds - elapsed }))
		}
		later(SOS_HOLD_MS, trigger)
	}, [clear, later, trigger])

	const release = useCallback(() => {
		if (!holding.current) return
		holding.current = false
		clear()
		setPhase({ kind: 'aborted' })
		later(SOS_ABORTED_MS, () => setPhase({ kind: 'idle' }))
	}, [clear, later])

	return { phase, press, release, buttonFrame, measure }
}
