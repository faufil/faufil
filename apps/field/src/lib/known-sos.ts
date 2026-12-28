// Whether the server last said the SOS is on for the followed Operation, kept on
// the phone apart from the react-query cache, like the Assignment (active-assignment.ts).
// That cache can be empty or thrown away (7 days, a new schema version) while the crew is
// still out there with no network: the SOS button must not depend on it. A server answer
// always has the last word (`sosAvailable`), and this record only stands in until one comes.
import AsyncStorage from '@react-native-async-storage/async-storage'

const SOS_KNOWN_STORAGE_KEY = 'faufil-field-sos-known'

interface OperationSos {
	sosEnabled: boolean
	status: string
}

// The Operation whose SOS the server last confirmed as on, or null to forget it.
export async function persistKnownSosOperation(operationId: string | null): Promise<void> {
	if (operationId) {
		await AsyncStorage.setItem(SOS_KNOWN_STORAGE_KEY, operationId)
	} else {
		await AsyncStorage.removeItem(SOS_KNOWN_STORAGE_KEY)
	}
}

export async function loadKnownSosOperation(): Promise<string | null> {
	try {
		return await AsyncStorage.getItem(SOS_KNOWN_STORAGE_KEY)
	} catch {
		return null
	}
}

export function operationSosOn(operation: OperationSos): boolean {
	return operation.sosEnabled && operation.status === 'ACTIVE'
}

// The server's answer when there is one (SOS turned off, Operation closed: no button);
// only while none has arrived does the record kept on the phone decide.
export function sosAvailable(operation: OperationSos | null | undefined, known: boolean): boolean {
	return operation ? operationSosOn(operation) : known
}
