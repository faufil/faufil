import type { DeviceChannel } from '@faufil/domain'
import type { PushProvider } from './push-provider'

export interface ProviderSelection {
	selected: PushProvider | null
	// The available-but-unannounced provider, for diagnostics only — lets a caller tell
	// "nothing is available" apart from "something is available, the server just won't take
	// it".
	firstAvailable: PushProvider | null
}

// Select the first provider both available on the device and
// announced by the server, the exact rule ("retient le premier provider
// disponible et annoncé"). Extracted out of push-notifications.ts as its own pure function
// so the selection rule is testable without the rest of `startPush`'s wiring (no fake
// storage, no diagnostics, no async ticks).
export function selectProvider(
	providers: PushProvider[],
	announcedChannels: DeviceChannel[],
): ProviderSelection {
	const available = providers.filter((provider) => provider.isAvailable())
	const selected =
		available.find((provider) => announcedChannels.includes(provider.channel)) ?? null
	return { selected, firstAvailable: available[0] ?? null }
}
