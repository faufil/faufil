import type { QueryClient } from '@tanstack/react-query'

import { requestOutboxDrain } from './outbox-retry-bus'

// What a tap on « Liaison perdue » does, wherever it shows. `onlineManager` alone cannot
// cover the transport-up-but-server-unreachable case; Also nudges the field
// write outbox, or it could keep waiting out whatever backoff it had climbed to.
export function retryLiaison(queryClient: QueryClient): void {
	void queryClient.refetchQueries()
	requestOutboxDrain()
}
