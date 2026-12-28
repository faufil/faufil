// Once dismissed, the route-suggestion warning never comes back on this browser.
// Storage is injected (not read from `window.localStorage` directly) so the read/write
// logic itself stays unit-testable without a DOM/jsdom environment.
const STORAGE_KEY = 'faufil-route-suggestion-notice-acknowledged'

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

export function isRouteSuggestionNoticeAcknowledged(storage: ReadableStorage): boolean {
	return storage.getItem(STORAGE_KEY) === 'true'
}

export function acknowledgeRouteSuggestionNotice(storage: WritableStorage): void {
	storage.setItem(STORAGE_KEY, 'true')
}
