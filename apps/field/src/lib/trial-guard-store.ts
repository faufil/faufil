import AsyncStorage from '@react-native-async-storage/async-storage'

// The phone's copy of what the trial protections need for each Operation, so a
// restart with no network applies the last known value, and so the location SDK can read
// it before `ready()` at a cold start (transistorsoft-provider.ts).
export const TRIAL_GUARD_STORAGE_KEY = 'faufil-field-trial-guard'

export interface TrialGuard {
	trial: boolean
	// The role shares its position (every role but Observateur).
	sharesPosition: boolean
	// Android: notifications were allowed once in this Operation. Before that, entering it
	// waits for them; after, switching them off only brings a banner.
	notificationsGatePassed: boolean
}

export const NOT_A_TRIAL: TrialGuard = {
	trial: false,
	sharesPosition: false,
	notificationsGatePassed: false,
}

// The iOS location mark: a trial Operation, and a role that shares its position.
export function showsTrialIndicator(guard: TrialGuard | null): boolean {
	return Boolean(guard?.trial && guard.sharesPosition)
}

type Stored = Record<string, TrialGuard>
// Writes read the whole record then write it back: chained, so two screens saving at once
// cannot lose one another's change.
let writeChain: Promise<void> = Promise.resolve()

async function loadAll(): Promise<Stored> {
	try {
		const raw = await AsyncStorage.getItem(TRIAL_GUARD_STORAGE_KEY)
		return raw ? (JSON.parse(raw) as Stored) : {}
	} catch {
		return {}
	}
}

export async function loadTrialGuard(operationId: string): Promise<TrialGuard | null> {
	return (await loadAll())[operationId] ?? null
}

export function saveTrialGuard(operationId: string, patch: Partial<TrialGuard>): Promise<void> {
	writeChain = writeChain.then(async () => {
		const all = await loadAll()
		all[operationId] = { ...(all[operationId] ?? NOT_A_TRIAL), ...patch }
		try {
			await AsyncStorage.setItem(TRIAL_GUARD_STORAGE_KEY, JSON.stringify(all))
		} catch {
			// Best effort: the server's answer still applies while the app runs.
		}
	})
	return writeChain
}
