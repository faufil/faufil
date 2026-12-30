// Whether Google Play services are on this phone, for the FCM provider (fcm.ts). Required
// lazily, like the messaging module: the native module is linked on Android only.
type AppModule = typeof import('@react-native-firebase/app')

function appModule(): AppModule {
	return require('@react-native-firebase/app') as AppModule
}

// Google Play services, asked at launch (the answer is asynchronous on the New
// Architecture, the contract's `isAvailable()` is not). `unknown` until it answers: the
// provider stays a candidate, and `start()` waits for the answer before asking for a token.
// A failed read is not kept: the next `start()` asks again instead of taking Google services
// as missing for the whole session.
let playServices: 'unknown' | 'available' | 'missing' = 'unknown'
let playServicesCheck: Promise<boolean> | null = null

export function checkPlayServices(): Promise<boolean> {
	if (!playServicesCheck) {
		playServicesCheck = appModule()
			.getUtils()
			.getPlayServicesStatus()
			.then((status) => {
				playServices = status.isAvailable ? 'available' : 'missing'
				return status.isAvailable
			})
			.catch((error: unknown) => {
				playServicesCheck = null
				throw error
			})
	}
	return playServicesCheck
}

// Starts the read if none is running; `isAvailable()` is synchronous, so the answer counts
// from the next call.
export function playServicesKnownMissing(): boolean {
	void checkPlayServices().catch(() => {})
	return playServices === 'missing'
}
