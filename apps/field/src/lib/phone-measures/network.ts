// The native side writes the network raw: what carries the data
// (`transport`) and, on mobile, the radio technology (radio-generation.ts). This turns them
// into the value the server keeps. A mobile network whose generation the phone does not give
// is `cellular`.
import type { PhoneNetwork } from '@faufil/domain'

import { radioGeneration } from './radio-generation'

export function toPhoneNetwork(transport: unknown, networkType: unknown): PhoneNetwork | null {
	switch (transport) {
		case 'none':
			return 'none'
		case 'wifi':
			return 'wifi'
		case 'cellular':
			return radioGeneration(networkType) ?? 'cellular'
		case 'ethernet':
		case 'other':
			return 'other'
		default:
			return null
	}
}
