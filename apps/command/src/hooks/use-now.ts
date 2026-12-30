import { useEffect, useState } from 'react'

// The current time in ms, read again every `everyMs` while the component is mounted.
export function useNow(everyMs = 30_000): number {
	const [nowMs, setNowMs] = useState(() => Date.now())
	useEffect(() => {
		const id = setInterval(() => setNowMs(Date.now()), everyMs)
		return () => clearInterval(id)
	}, [everyMs])
	return nowMs
}
