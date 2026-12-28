// `accessibilityLiveRegion` (set directly on a surface's own container, Android
// only — see ToastHost/LiaisonBanner/etc.) has no effect on iOS: VoiceOver only picks up
// a spontaneous message via an explicit `AccessibilityInfo.announceForAccessibility`
// call. This hook is that iOS half, kept out of every surface's own component so the
// dedup/platform-gating logic exists exactly once.
//
// `announceForAccessibilityWithOptions`'s `priority` option is iOS-only (its Android
// path silently ignores it and just calls the plain announce) — calling it unconditionally
// would double-announce on Android, once from this hook and once from the live region
// prop. Gating to iOS here is what keeps the two paths non-overlapping.
import { useEffect, useRef } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

export type AnnouncementTone = 'polite' | 'assertive'

// `polite` → `low` (never interrupts ongoing speech, can itself be interrupted) and
// `assertive` → `high` (interrupts ongoing speech, cannot itself be interrupted) — the
// same two-tier meaning `accessibilityLiveRegion` carries on Android, mapped onto the
// only priority axis `announceForAccessibilityWithOptions` exposes.
function priorityFor(tone: AnnouncementTone): 'low' | 'high' {
	return tone === 'assertive' ? 'high' : 'low'
}

// `message` is `null` while the surface isn't showing anything — pass the visible text
// verbatim (same string VoiceOver would read off the container if `accessibilityLiveRegion`
// worked on iOS) so nothing here duplicates the surface's own copy.
export function useAnnounceOnAppear(message: string | null, tone: AnnouncementTone = 'polite') {
	const lastAnnounced = useRef<string | null>(null)

	useEffect(() => {
		if (Platform.OS !== 'ios') return
		if (message === null || message === lastAnnounced.current) return
		lastAnnounced.current = message
		AccessibilityInfo.announceForAccessibilityWithOptions(message, { priority: priorityFor(tone) })
	}, [message, tone])
}
