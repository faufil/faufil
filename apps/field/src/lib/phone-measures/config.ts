// The server says whether this person is measured (`phoneMeasure.config`).
// The answer is kept on the phone, so the headless task and an offline start follow the last
// one without asking. Unknown means no: nothing is measured before the server said yes.
import AsyncStorage from '@react-native-async-storage/async-storage'

export const PHONE_MEASURES_CONFIG_KEY = 'faufil-field-phone-measures'

export async function loadMeasureFlag(): Promise<boolean> {
	try {
		return (await AsyncStorage.getItem(PHONE_MEASURES_CONFIG_KEY)) === 'true'
	} catch {
		return false
	}
}

/** Asks the server; offline or on an error, the last answer kept. */
export async function refreshMeasureFlag(
	fetchConfig: () => Promise<{ measure: boolean }>,
): Promise<boolean> {
	let measure: boolean
	try {
		measure = (await fetchConfig()).measure === true
	} catch {
		return loadMeasureFlag()
	}
	try {
		await AsyncStorage.setItem(PHONE_MEASURES_CONFIG_KEY, String(measure))
	} catch {
		// Kept for this run only.
	}
	return measure
}

/** Sign-out and local wipe: the next person on this phone waits for their own answer. */
export async function forgetMeasureFlag(): Promise<void> {
	try {
		await AsyncStorage.removeItem(PHONE_MEASURES_CONFIG_KEY)
	} catch {
		// The local wipe removes it too.
	}
}
