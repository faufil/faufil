// What « Opération ouverte » needs from the phone: its notifications and, app closed, the session.
import { operationOpenedIn } from '@faufil/domain'

import { getAuthToken, loadCachedToken } from '../auth-client'
import { loadStoredSelection, resolveProfile } from '../server-profile'
import { createFieldTrpcClient } from '../trpc'
import { notificationProvider } from './index'
import type { OperationOpenedDeps } from './operation-opened'

// The person is in the Operation: its « Opération ouverte » has said what it had to say.
export function dismissOperationOpened(operationId: string): Promise<void> {
	return notificationProvider.cancelDisplayedWhere(
		(data) => operationOpenedIn(data) === operationId,
	)
}

// A push reaching a closed app reads the session from storage, as background-content.ts does.
export async function backgroundOperationStatus(): Promise<OperationOpenedDeps['status']> {
	try {
		await loadCachedToken()
		if (!getAuthToken()) return undefined
		const client = createFieldTrpcClient(resolveProfile(await loadStoredSelection()))
		return (id) =>
			client.operation.get.query({ id }).then((operation) => operation?.status ?? 'GONE')
	} catch {
		return undefined
	}
}
