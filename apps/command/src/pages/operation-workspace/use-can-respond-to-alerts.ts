import type { OperationRole } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'

import { canManageOperation, isReadOnlyRole } from '@/lib/authorization'
import { useTRPC } from '@/lib/trpc'

import { useOptionalOperationWorkspace } from './workspace-context'

// No live event when the list of Responsables changes: read it again now and then, so a
// Membre added to it gets the Alertes and one removed stops asking for them.
const RESPONDERS_REFRESH_MS = 30_000

// The server's `canRespondToAlerts`: Admin and Éditeur, and the
// Responsables d'alerte whatever their role, an Observateur never. Any member reads the
// list of Responsables, so this answers without an error for the others.
export function useCanRespondToAlerts(
	operationId: string,
	membership: { userId: string; role: OperationRole } | null,
): boolean {
	const trpc = useTRPC()
	const role = membership?.role
	const staff = canManageOperation(role)
	const { data: responders } = useQuery({
		...trpc.operation.listAlertResponders.queryOptions({ operationId }),
		enabled: !!membership && !staff && !isReadOnlyRole(role),
		refetchInterval: RESPONDERS_REFRESH_MS,
	})
	if (!membership || isReadOnlyRole(role)) return false
	return staff || (responders ?? []).some((responder) => responder.userId === membership.userId)
}

// The same answer inside the workspace, for a component under its provider; false outside
// it (the public link's map).
export function useWorkspaceCanRespondToAlerts(operationId: string): boolean {
	const ws = useOptionalOperationWorkspace()
	return useCanRespondToAlerts(operationId, ws?.myMembership ?? null)
}
