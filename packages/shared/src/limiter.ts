// At most `max` tasks at once; the others wait their turn, first come first served. Each
// use has its own: the zone théorique, the Zone d'accès and the itineraries of
// « Mesurer » never wait for one another.
export function createLimiter(max: number) {
	let running = 0
	const waiting: (() => void)[] = []
	return async function limit<T>(task: () => Promise<T>): Promise<T> {
		// A freed slot goes straight to the next waiter, still counted in `running`, so a
		// newcomer arriving before the waiter resumes cannot take it too.
		if (running < max) running++
		else await new Promise<void>((resolve) => waiting.push(resolve))
		try {
			return await task()
		} finally {
			const next = waiting.shift()
			if (next) next()
			else running--
		}
	}
}
