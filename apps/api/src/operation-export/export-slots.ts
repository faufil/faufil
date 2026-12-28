// At most `max` exports at once on this server; the caller answers 429 beyond.
export function exportSlots(max: number) {
	let used = 0
	const full = () => used >= max
	return {
		full,
		acquire(): (() => void) | null {
			if (full()) return null
			used++
			let released = false
			return () => {
				if (released) return
				released = true
				used--
			}
		},
	}
}
