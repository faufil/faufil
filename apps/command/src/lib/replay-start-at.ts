import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'

// `timeTravel?at=<ms>`: « Rejouer » on a Trajet opens the Rejeu at its departure.
// A malformed value is dropped, like the camera's (camera-search-schema.ts).
export const replaySearchSchema = z.object({
	at: z.number().int().positive().optional().catch(undefined),
})

// Moves the Rejeu to `at` once, then takes it off the address: a later visit starts live.
export function useReplayStartAt(isTimeTravel: boolean, scrubCommit: (time: number) => void) {
	const navigate = useNavigate()
	const { at } = useSearch({ strict: false }) as { at?: number }
	// biome-ignore lint/correctness/useExhaustiveDependencies: scrubCommit is rebuilt every render.
	useEffect(() => {
		if (!isTimeTravel || at === undefined) return
		scrubCommit(at)
		navigate({
			to: '.',
			search: (prev: Record<string, unknown>) => ({ ...prev, at: undefined }),
			replace: true,
		})
	}, [isTimeTravel, at])
}
