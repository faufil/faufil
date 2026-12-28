import { useQueryClient } from '@tanstack/react-query'

import { refetchStillRestored } from '../lib/restored-queries'
import { useIntervalWhenActive } from './useIntervalWhenActive'
import { useRestoredCacheAge } from './useRestoredCacheAge'

// Under the 30 s target, once the server answers again.
export const RESTORED_REFRESH_INTERVAL_MS = 10_000

// While a screen shows « Données du cache », the restored data is reread at once,
// then on a slow beat until nothing restored is left. Not gated on the Liaison: it only
// comes back after a request succeeds, and with tracking paused this may be the only
// request left. No timer while nothing restored is shown or the app is in the background.
// Mounted once, in MainTabs, rather than by each notice.
export function useRefreshRestoredQueries(): void {
	const queryClient = useQueryClient()
	const noticeShown = useRestoredCacheAge() !== null
	useIntervalWhenActive(
		() => void refetchStillRestored(queryClient),
		noticeShown ? RESTORED_REFRESH_INTERVAL_MS : false,
	)
}
