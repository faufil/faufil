import { useEffect, useState } from 'react'

import { loadKnownSosOperation, operationSosOn, persistKnownSosOperation } from '../lib/known-sos'

// Whether the SOS the server last confirmed is on for this Operation: read once at
// mount, then rewritten on every answer the server gives about the Operation.
export function useKnownSos(
	operationId: string,
	operation: { sosEnabled: boolean; status: string } | null | undefined,
): boolean {
	const [knownOperationId, setKnownOperationId] = useState<string | null>(null)
	useEffect(() => {
		void loadKnownSosOperation().then(setKnownOperationId)
	}, [])
	const sosOn = operation ? operationSosOn(operation) : undefined
	useEffect(() => {
		if (sosOn === undefined) return
		setKnownOperationId(sosOn ? operationId : null)
		persistKnownSosOperation(sosOn ? operationId : null).catch(() => undefined) // best-effort
	}, [sosOn, operationId])
	return knownOperationId === operationId
}
