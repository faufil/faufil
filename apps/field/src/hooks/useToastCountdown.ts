import { useEffect, useRef } from 'react'

// ToastHost's timer. Keyed on the toast's id, not on the object: re-rendering for an
// unrelated reason must not restart a toast's countdown half-way through.
//
// `null` duration means "stays until dismissed": a toast offering a recovery action, or
// any toast while a screen reader is active.
//
// Screens pass a new `onDismiss` on every render. It is kept in a ref, out of the
// effect's dependencies: a map re-rendering on each position restarted the countdown.
export function useToastCountdown(
	toastId: string | undefined,
	duration: number | null,
	onDismiss: () => void,
) {
	const onDismissRef = useRef(onDismiss)
	onDismissRef.current = onDismiss

	useEffect(() => {
		if (toastId === undefined || duration === null) return
		const timer = setTimeout(() => onDismissRef.current(), duration)
		return () => clearTimeout(timer)
	}, [toastId, duration])
}
