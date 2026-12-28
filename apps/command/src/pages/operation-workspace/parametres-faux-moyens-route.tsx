import { Navigate } from '@tanstack/react-router'

import { canManageFakeMoyens } from '@/lib/fake-moyens'

import { FauxMoyensSection } from './parametres-faux-moyens-section'
import { parametresTo } from './parametres-sections'
import { useOperationWorkspace } from './workspace-context'

export function ParametresFauxMoyensRoute() {
	const ws = useOperationWorkspace()
	if (!ws.operation) return null
	const allowed = canManageFakeMoyens(ws.operation, ws.canManageOps)
	// A real Opération has no Faux moyens, and only a manager sets them up: the direct
	// address goes to the overview. The role is known once the members are (`canManageOps` is
	// false until then), so a manager is not sent away while they load.
	if (!allowed && (ws.operation.type !== 'TRAINING' || ws.members !== undefined)) {
		return (
			<Navigate
				to={parametresTo('vue-ensemble')}
				params={{ operationId: ws.operationId }}
				replace
			/>
		)
	}
	if (!allowed) return null
	return (
		<FauxMoyensSection
			operation={ws.operation}
			assets={ws.assets ?? []}
			canManageOps={ws.canManageOps}
			readOnly={ws.readOnly}
		/>
	)
}
