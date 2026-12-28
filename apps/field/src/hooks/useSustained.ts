import { useEffect, useState } from 'react'

// True once `active` has held for `delayMs` without a break, false as soon as it
// drops. Keeps a state that only lasts a moment (the first seconds after launch) from flashing.
export function useSustained(active: boolean, delayMs: number): boolean {
	const [sustained, setSustained] = useState(false)
	useEffect(() => {
		setSustained(false)
		if (!active) return
		const timer = setTimeout(() => setSustained(true), delayMs)
		return () => clearTimeout(timer)
	}, [active, delayMs])
	return active && sustained
}
