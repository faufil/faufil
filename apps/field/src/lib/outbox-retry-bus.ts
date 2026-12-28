// Lets the Liaison banner (mounted in RootNavigator, above MainTabs) ask the
// outbox drain loop (mounted once inside MainTabs, see useFieldOutbox.ts's own header)
// to try now, without threading the outbox instance through the navigator hierarchy for
// the sake of this one call site. Same module-level pub-sub shape as liaison-store.ts:
// the two are unrelated concepts, but neither can go through props or a context here.
const listeners = new Set<() => void>()

export function requestOutboxDrain(): void {
	for (const listener of listeners) listener()
}

export function onOutboxDrainRequested(listener: () => void): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}
