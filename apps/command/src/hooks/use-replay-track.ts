import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { type ReplayData, appendReplayData, toReplayData } from '@/lib/replay-track'
import type { ReplaySession } from '@/lib/time-travel-playback'
import { useTRPC } from '@/lib/trpc'

const DELTA_RETRY_DELAY_MS = 5000

interface LoadedSession {
	sessionId: number
	// Upper bound of what `data` covers. Starts at the session's frozen `until`
	// and only moves forward through delta loads.
	bound: number
	data: ReplayData
}

// The replay session's history: one `replay.track` load over
// [Operation start, session.until], then, only when `at` (`replayTrackTarget`) runs past
// that bound while the live has moved on, one delta load [bound, now] at a time,
// appended at the end. Nothing else ever hits the network while replaying.
export function useReplayTrack(params: {
	operationId: string
	operationStart: number | null
	session: ReplaySession | null
	at: number
	nowMs: number
}): { data: ReplayData | null; isLoading: boolean } {
	const { operationId, operationStart, session, at, nowMs } = params
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const { data: initial } = useQuery(
		trpc.replay.track.queryOptions(
			{
				operationId,
				since: new Date(operationStart ?? 0),
				until: new Date(session?.until ?? 0),
			},
			{
				enabled: session != null && operationStart != null,
				// The past doesn't change under a frozen bound: never refetch on focus.
				staleTime: Number.POSITIVE_INFINITY,
				gcTime: 0,
			},
		),
	)

	const [loaded, setLoaded] = useState<LoadedSession | null>(null)
	useEffect(() => {
		if (!session || !initial) {
			setLoaded(null)
			return
		}
		setLoaded({ sessionId: session.id, bound: session.until, data: toReplayData(initial) })
	}, [session, initial])

	const deltaInFlightRef = useRef(false)
	// A failed delta is retried at most every few seconds, not on every frame.
	const retryAfterRef = useRef(0)
	useEffect(() => {
		if (!loaded || deltaInFlightRef.current || Date.now() < retryAfterRef.current) return
		if (at <= loaded.bound || nowMs <= loaded.bound) return
		deltaInFlightRef.current = true
		const { sessionId, bound } = loaded
		const until = nowMs
		queryClient
			.fetchQuery(
				trpc.replay.track.queryOptions({
					operationId,
					since: new Date(bound),
					until: new Date(until),
				}),
			)
			.then((delta) => {
				setLoaded((current) =>
					current && current.sessionId === sessionId && current.bound === bound
						? { sessionId, bound: until, data: appendReplayData(current.data, delta) }
						: current,
				)
			})
			.catch(() => {
				retryAfterRef.current = Date.now() + DELTA_RETRY_DELAY_MS
			})
			.finally(() => {
				deltaInFlightRef.current = false
			})
	}, [loaded, at, nowMs, operationId, queryClient, trpc])

	// Says so once per session rather than drawing a partial history in silence.
	const warnedSessionIdRef = useRef<number | null>(null)
	useEffect(() => {
		if (!loaded?.data.truncated || warnedSessionIdRef.current === loaded.sessionId) return
		warnedSessionIdRef.current = loaded.sessionId
		toast.warning(t('workspace.timeTravel.trailTruncated'))
	}, [loaded, t])

	const current = loaded && session && loaded.sessionId === session.id ? loaded : null
	return { data: current?.data ?? null, isLoading: session != null && current == null }
}
