import { useEffect, useMemo, useRef, useState } from 'react'

import { useAnimationFrameValue } from '@/hooks/use-animation-frame-value'
import { useReplayActivity } from '@/hooks/use-replay-activity'
import { useReplayTrack } from '@/hooks/use-replay-track'
import type { ActivityBin } from '@/lib/replay-activity'
import { isAtLiveEdge } from '@/lib/replay-live-edge'
import { type ReplayMapState, replayStateAt } from '@/lib/replay-track'
import { replayTrackTarget } from '@/lib/replay-track-target'
import { type ReplaySession, advancePlayback, nextReplaySession } from '@/lib/time-travel-playback'

export interface TimeTravelPlayback {
	// The live edge, ticking once a second while the tab is active — only
	// consumed for display (the scrubber's right bound) and to clamp playback.
	nowMs: number
	selectedTime: number
	isLive: boolean
	isPlaying: boolean
	speed: number
	// Markers, trails and crew at `selectedTime`, at most once per animation
	// frame, all read from the same history: they always move together. Null
	// while live or while the history is still loading.
	replayState: ReplayMapState | null
	// The replay session's one-time history load is in flight.
	isLoadingHistory: boolean
	activity: ActivityBin[] // Moyens moving per slice of [start, now]
	scrubStart: () => void
	scrub: (time: number) => void
	scrubCommit: (time: number) => void
	goLive: () => void
	togglePlay: () => void
	setSpeed: (speed: number) => void
}

// The whole Rejeu playback engine: the rAF loop and
// the session whose history loads once (`useReplayTrack`), read at `selectedTime`
// client-side. The pure, tested calculation lives in `lib/`; this is only the wiring.
export function useTimeTravelPlayback(params: {
	isActive: boolean // the Rejeu tab is shown; clock, loop and session are off otherwise
	operationId: string
	operationStart: number | null // `activatedAt`, null while still PREPARING
}): TimeTravelPlayback {
	const { isActive, operationId, operationStart } = params

	const [nowMs, setNowMs] = useState(() => Date.now())
	// Live, the selected instant is the clock, not a copy an effect could write over
	// a press on « Lecture » (its rewind to the start lost). `pastTime` holds the rest.
	const [pastTime, setPastTime] = useState(() => Date.now())
	const [isLive, setIsLive] = useState(true)
	const [isPlaying, setIsPlaying] = useState(false)
	const [playbackSpeed, setPlaybackSpeed] = useState(16)

	useEffect(() => {
		if (!isActive) return
		setNowMs(Date.now()) // Stood still while hidden: catch up at once
		const id = setInterval(() => setNowMs(Date.now()), 1000)
		return () => clearInterval(id)
	}, [isActive])
	const selectedTime = isLive ? nowMs : pastTime
	useEffect(() => {
		if (!isActive) setIsPlaying(false)
	}, [isActive])

	const nowMsRef = useRef(nowMs)
	nowMsRef.current = nowMs
	const speedRef = useRef(playbackSpeed)
	speedRef.current = playbackSpeed
	const selectedTimeRef = useRef(selectedTime)
	selectedTimeRef.current = selectedTime
	useEffect(() => {
		if (!isPlaying) return
		let raf = 0
		let last = performance.now()
		let current = selectedTimeRef.current
		const tick = (frameTime: number) => {
			const dtMs = frameTime - last
			last = frameTime
			const step = advancePlayback(current, dtMs, speedRef.current, nowMsRef.current)
			current = step.next
			setPastTime(step.next)
			if (step.reachedLive) {
				setIsPlaying(false)
				setIsLive(true)
				return
			}
			raf = requestAnimationFrame(tick)
		}
		raf = requestAnimationFrame(tick)
		return () => cancelAnimationFrame(raf)
	}, [isPlaying])

	// The replay session (opened on the tab and on each return to
	// live, `until` frozen at the real instant: `nowMs` only ticks each second) stays
	// untouched while `nowMs` and `selectedTime` advance: the load is keyed on it.
	const lastReplaySessionIdRef = useRef(0)
	const [replaySession, setReplaySession] = useState<ReplaySession | null>(null)
	useEffect(() => {
		const now = Date.now() // read once: StrictMode calls the updater twice
		setReplaySession((current) => {
			const next = nextReplaySession(current, {
				isActive,
				isLive,
				now,
				nextSessionId: lastReplaySessionIdRef.current + 1,
			})
			if (next && next !== current) lastReplaySessionIdRef.current = next.id
			return next
		})
	}, [isActive, isLive])

	// Read once per frame. At live, deltas keep the strip counting.
	const frameTime = useAnimationFrameValue(selectedTime)
	const replaying = isActive && !isLive
	const track = useReplayTrack({
		operationId,
		operationStart,
		session: replaySession,
		at: replayTrackTarget({ isActive, isLive, frameTime, selectedTime, now: nowMs }),
		nowMs,
	})
	const replayState = useMemo(
		() => (replaying && track.data ? replayStateAt(track.data, frameTime) : null),
		[replaying, track.data, frameTime],
	)
	const activity = useReplayActivity(track.data, operationStart, nowMs)

	// The pause lands the instant the gesture *starts*, so the rAF loop isn't writing
	// selectedTime under the operator's fingers. The map follows the drag itself;
	// the live edge is only re-armed on release (`scrubCommit`), so a drag passing near
	// the right end doesn't close and reopen the replay session.
	const scrubStart = () => setIsPlaying(false)
	function scrub(time: number) {
		setPastTime(time)
		if (!isAtLiveEdge(time, Date.now())) setIsLive(false)
	}
	function scrubCommit(time: number) {
		setPastTime(time)
		setIsLive(isAtLiveEdge(time, Date.now()))
	}
	function goLive() {
		setIsPlaying(false)
		setIsLive(true)
		setPastTime(nowMs)
	}
	function togglePlay() {
		if (isLive) {
			setIsLive(false)
			setPastTime(operationStart ?? nowMs)
		}
		setIsPlaying((playing) => !playing)
	}

	return {
		nowMs,
		selectedTime,
		isLive,
		isPlaying,
		speed: playbackSpeed,
		replayState,
		isLoadingHistory: replaying && track.isLoading,
		activity,
		scrubStart,
		scrub,
		scrubCommit,
		goLive,
		togglePlay,
		setSpeed: setPlaybackSpeed,
	}
}
