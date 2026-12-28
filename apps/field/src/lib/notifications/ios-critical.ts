import { HAS_CRITICAL_ALERTS_ENTITLEMENT } from './critical-entitlement'

// A `critical` notification is an iOS Critical Alert only when the build carries
// Apple's entitlement. Without it, it stays an ordinary notification, default sound.
export function iosCriticalFields(critical: boolean | undefined) {
	return critical && HAS_CRITICAL_ALERTS_ENTITLEMENT
		? { ios: { critical: true, criticalVolume: 1.0 } }
		: {}
}
