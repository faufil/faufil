// The generation of a mobile network, from what the native side
// writes raw: Android's `TelephonyManager.NETWORK_TYPE_*` (a number) or the iPhone's
// `CTRadioAccessTechnology*` (a string). Undefined when the phone does not give it (no
// `READ_BASIC_PHONE_STATE` before Android 13, a technology iOS added later).
import type { PhoneNetwork } from '@faufil/domain'

// TelephonyManager.NETWORK_TYPE_* values, stable since they were added.
const ANDROID: Record<number, PhoneNetwork> = {
	1: '2g', // GPRS
	2: '2g', // EDGE
	3: '3g', // UMTS
	4: '2g', // CDMA
	5: '3g', // EVDO_0
	6: '3g', // EVDO_A
	7: '2g', // 1xRTT
	8: '3g', // HSDPA
	9: '3g', // HSUPA
	10: '3g', // HSPA
	11: '2g', // IDEN
	12: '3g', // EVDO_B
	13: '4g', // LTE
	14: '3g', // EHRPD
	15: '3g', // HSPAP
	16: '2g', // GSM
	17: '3g', // TD_SCDMA
	19: '4g', // LTE_CA
	20: '5g', // NR
}

// CTRadioAccessTechnology* values, without their prefix.
const IOS: Record<string, PhoneNetwork> = {
	GPRS: '2g',
	Edge: '2g',
	CDMA1x: '2g',
	WCDMA: '3g',
	HSDPA: '3g',
	HSUPA: '3g',
	CDMAEVDORev0: '3g',
	CDMAEVDORevA: '3g',
	CDMAEVDORevB: '3g',
	eHRPD: '3g',
	LTE: '4g',
	NRNSA: '5g',
	NR: '5g',
}
const IOS_PREFIX = 'CTRadioAccessTechnology'

export function radioGeneration(networkType: unknown): PhoneNetwork | undefined {
	if (typeof networkType === 'number') return ANDROID[networkType]
	if (typeof networkType !== 'string' || !networkType.startsWith(IOS_PREFIX)) return undefined
	const name = networkType.slice(IOS_PREFIX.length)
	return Object.hasOwn(IOS, name) ? IOS[name] : undefined
}
