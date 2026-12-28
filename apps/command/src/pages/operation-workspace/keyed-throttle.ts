// At most one run per key and per interval. The first call runs at once; calls
// inside the interval fold into a single run at its end, so the last change is never lost.
export function createKeyedThrottle(intervalMs: number) {
	const windows = new Map<string, { timer: ReturnType<typeof setTimeout>; pending: boolean }>()

	function open(key: string, run: () => void) {
		const timer = setTimeout(() => {
			const window = windows.get(key)
			windows.delete(key)
			if (window?.pending) {
				run()
				open(key, run)
			}
		}, intervalMs)
		windows.set(key, { timer, pending: false })
	}

	return {
		run(key: string, run: () => void) {
			const window = windows.get(key)
			if (window) {
				window.pending = true
				return
			}
			run()
			open(key, run)
		},
		cancel() {
			for (const window of windows.values()) clearTimeout(window.timer)
			windows.clear()
		},
	}
}
