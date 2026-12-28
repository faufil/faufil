import type { DeviceChannel } from '@faufil/domain'
import type { PushRegistration } from './device-address'
import type { StartPushDeps } from './push-notifications'
import type { PushProvider, PushProviderHandlers } from './push-provider'

// A controllable fake provider: `isAvailable`/`channel` fixed, plus a captured handlers
// object so a test can drive `onAddress`/`onAddressRevoked`/`onMessage` directly — the same
// "hand-rolled fake, no native module" idiom the old distributor/registrar fakes used.
export function fakeProvider(channel: DeviceChannel, available = true) {
	let handlers: PushProviderHandlers | undefined
	let startCalls = 0
	const provider: PushProvider = {
		channel,
		isAvailable: () => available,
		start: (h) => {
			startCalls += 1
			handlers = h
		},
	}
	return {
		provider,
		get startCalls() {
			return startCalls
		},
		emitAddress: (address: string) => handlers?.onAddress(address),
		emitAddressRevoked: () => handlers?.onAddressRevoked(),
		emitMessage: (raw: string) => handlers?.onMessage(raw),
	}
}

export function fakeStartPushDeps(overrides: Partial<StartPushDeps> = {}): {
	deps: StartPushDeps
	registered: PushRegistration[]
	deregistered: string[]
	displayed: Array<{ id?: string; title: string; body: string; family: string }>
} {
	const registered: PushRegistration[] = []
	const deregistered: string[] = []
	const displayed: Array<{ id?: string; title: string; body: string; family: string }> = []
	const base: StartPushDeps = {
		providers: [],
		announcedChannels: [],
		ensureChannelAndPermission: async () => {},
		registerAddress: async (registration) => {
			registered.push(registration)
		},
		deregisterAddress: async (address) => {
			deregistered.push(address)
		},
		displayPush: async (content) => {
			displayed.push(content)
		},
		translate: (key) => key,
		...overrides,
	}
	return { deps: base, registered, deregistered, displayed }
}
