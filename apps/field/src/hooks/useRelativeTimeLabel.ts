import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatAgeSince } from '@faufil/i18n'
import { useTimeoutWhenActive } from './useIntervalWhenActive'

// live-refreshing "Il y a Xs"/"Il y a X min" for the phone card's last-
// send time, a local re-render off `since` (already in memory) with no
// network request. Self-adjusting cadence via a re-scheduled `setTimeout`
// (not a fixed `setInterval`): ticks every second while under a minute so
// the seconds visibly count up, then every 10s once past that (minutes
// granularity doesn't need per-second re-renders) — a plain `setInterval`
// fixed at setup time would keep the 1s cadence forever once past the
// minute mark instead of relaxing it.
//
// /Sentry FIELD-2 — mounted on a permanently-mounted tab screen
// (AssetScreen), so this ticked all through a 4h34 background session with nothing
// ever draining the resulting re-renders. `useTimeoutWhenActive` (not a plain
// self-rescheduled `setTimeout` anymore) suspends it while backgrounded; no explicit
// immediate tick is needed on return, because the label itself is recomputed fresh on
// every render below, and returning to the foreground already causes one.
export function useRelativeTimeLabel(since: Date | null): string | null {
	const { t } = useTranslation()
	const [, forceTick] = useState(0)

	useTimeoutWhenActive(
		() => forceTick((n) => n + 1),
		() => {
			if (!since) return false
			const elapsedMs = Date.now() - since.getTime()
			return elapsedMs < 60_000 ? 1_000 : 10_000
		},
	)

	if (!since) return null
	// Escalates past the minute now: a day-old ping read « Il y a 1447 min ».
	return t('field.phone.relativeAgo', { age: formatAgeSince(t, since) })
}
