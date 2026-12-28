// Which Operation `usePositionTracking` is currently reporting
// positions for, persisted per device so a headless task invocation (no
// React tree, no navigation route params — see headless-task.ts) can still
// find it. Written by the hook whenever its own `operationId` argument is
// non-null (see its own comment) — the clearing side moved
// exclusively to `stopPositionTracking`, called only on an established fact
// (sign-out, leave-operation, confirmed assignment loss), so a stale value
// never outlives the tracking it described but a merely-not-yet-resolved
// Assignment query no longer wipes it either.
import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEY = 'faufil-field-active-operation-id'
// The Operation's name, written by the same effect
// (usePositionTracking.ts) at the same moment as its id above, so the two can never
// drift out of sync. Needed offline: OperationPickerScreen's normal list can't load
// without network, but resuming the Operation this phone is already tracking for
// should still say which one by name instead of a bare id to tap blind.
const NAME_STORAGE_KEY = 'faufil-field-active-operation-name'

export async function persistActiveOperationId(operationId: string | null): Promise<void> {
	if (operationId) {
		await AsyncStorage.setItem(STORAGE_KEY, operationId)
	} else {
		await AsyncStorage.removeItem(STORAGE_KEY)
	}
}

export async function loadActiveOperationId(): Promise<string | null> {
	try {
		return await AsyncStorage.getItem(STORAGE_KEY)
	} catch {
		return null
	}
}

export async function persistActiveOperationName(name: string | null): Promise<void> {
	if (name) {
		await AsyncStorage.setItem(NAME_STORAGE_KEY, name)
	} else {
		await AsyncStorage.removeItem(NAME_STORAGE_KEY)
	}
}

export async function loadActiveOperationName(): Promise<string | null> {
	try {
		return await AsyncStorage.getItem(NAME_STORAGE_KEY)
	} catch {
		return null
	}
}
