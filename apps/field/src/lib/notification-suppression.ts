import type { NotificationNavigationTarget } from '../hooks/useNotificationNavigation'
import type { MainTabParamList } from '../navigation'

// A local notification is suppressed exactly when the tab it would
// route the user to (via useNotificationNavigation.ts's `data.target`) is
// the one already on screen: the user can already see what the notification
// would tell them. Only while the app itself is on screen: a phone in a
// pocket with the right tab left open sees nothing. A standalone pure function so
// the predicate is unit-testable without mounting React Navigation's tree, and
// shared by every notification-firing hook. `targetTab` is narrowed to
// `NotificationNavigationTarget` since Map/More are never a notification's
// destination.
export function shouldSuppressNotification(
	activeTab: keyof MainTabParamList,
	targetTab: NotificationNavigationTarget,
	appActive: boolean,
): boolean {
	return appActive && activeTab === targetTab
}
