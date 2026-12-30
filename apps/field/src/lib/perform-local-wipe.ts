// The real stores behind `wipeLocalData`, for every erasure path.
import { clearFieldSessionCache } from './auth-client'
import { clearWipedStorageKeys } from './clear-wiped-storage-keys'
import { locationProvider } from './location'
import { resetBeaconLink } from './meshcore/beacon-link'
import { deleteAllAttachmentFiles } from './message-attachment-files'
import { notificationProvider } from './notifications'
import { cancelAllSoloNotifications } from './notifications/solo-outing'
import { resetOfflineMapPacks } from './offline-map-pack-manager'
import { resetPoiOutboxState } from './poi-outbox-store'
import { resetReceivedRecordsState } from './received-records/received-records-store'
import { resetSentLogState } from './sent-log-store'
import { stopPositionTracking } from './stop-tracking'
import { wipeLocalData } from './wipe-local-data'

export async function performLocalWipe(): Promise<void> {
	await cancelAllSoloNotifications().catch((error) => {
		console.warn('[performLocalWipe] step "cancelSoloReminders" failed', error)
	})
	// Every notification of the session, the SOS reminders scheduled for later too.
	await notificationProvider.cancelAllNotifications()
	await deleteAllAttachmentFiles() // Message photos and PDF kept on the phone
	// The linked beacon goes with its stored settings: the next account links its own.
	await resetBeaconLink().catch((error) => {
		console.warn('[performLocalWipe] step "resetBeaconLink" failed', error)
	})
	await wipeLocalData({
		stopTracking: () => stopPositionTracking('local-wipe'),
		destroySdkResidue: () => locationProvider.wipeResidualData(),
		resetOfflineMapPacks,
		clearKeychainSession: clearFieldSessionCache,
		clearStorageKeys: clearWipedStorageKeys,
		resetOutbox: async () => {
			resetPoiOutboxState()
			resetSentLogState()
			resetReceivedRecordsState()
		},
		onError: (step, error) => {
			console.warn(`[performLocalWipe] step "${step}" failed`, error)
		},
	})
}
