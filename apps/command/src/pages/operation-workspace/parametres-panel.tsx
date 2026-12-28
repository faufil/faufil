import { useNavigate } from '@tanstack/react-router'

import { useAlertRespondersAccess, useSettingsAccess } from './parametres-access'
import { AutorisationsSection } from './parametres-autorisations-section'
import { InformationsSection } from './parametres-informations-section'
import { MembresSection } from './parametres-membres-section'
import { MoyensEquipesSection } from './parametres-moyens-equipes-section'
import { SecuriteSection } from './parametres-securite-section'
import { ZoneSection } from './parametres-zone-section'
import { useOperationWorkspace } from './workspace-context'

export function ParametresInformationsRoute() {
	const ws = useOperationWorkspace()
	const navigate = useNavigate()
	const { canEdit } = useSettingsAccess('general')
	if (!ws.operation) return null
	return (
		<InformationsSection
			operation={ws.operation}
			canManageOps={ws.canManageOps}
			isOperationAdmin={ws.isOperationAdmin}
			readOnly={ws.readOnly}
			editable={canEdit}
			trial={ws.organization?.tier === 'TRIAL'}
			assetCount={ws.assets?.length}
			onOperationDeleted={() =>
				navigate({
					to: '/organizations/$organizationId',
					params: { organizationId: ws.operation?.owningOrganizationId as string },
				})
			}
		/>
	)
}

export function ParametresZoneRoute() {
	const ws = useOperationWorkspace()
	const { canEdit } = useSettingsAccess('zone')
	return ws.operation && <ZoneSection operation={ws.operation} editable={canEdit} />
}

export function ParametresAutorisationsRoute() {
	const ws = useOperationWorkspace()
	const { canEdit } = useSettingsAccess('autorisations')
	return ws.operation && <AutorisationsSection operation={ws.operation} editable={canEdit} />
}

export function ParametresSecuriteRoute() {
	const ws = useOperationWorkspace()
	const { canEdit } = useSettingsAccess('securite')
	const responders = useAlertRespondersAccess()
	if (!ws.operation) return null
	return (
		<SecuriteSection
			operation={ws.operation}
			members={ws.members ?? []}
			canEdit={canEdit}
			canEditResponders={responders.canEdit}
			isOperationAdmin={ws.isOperationAdmin}
		/>
	)
}

export function ParametresMoyensRoute() {
	const ws = useOperationWorkspace()
	const { canEdit } = useSettingsAccess('moyens')
	if (!ws.operation) return null
	return (
		<MoyensEquipesSection
			operationId={ws.operationId}
			organizationId={ws.operation.owningOrganizationId}
			teams={ws.teams ?? []}
			assets={ws.assets ?? []}
			assetsLoading={ws.assetsLoading}
			statuses={ws.statuses ?? []}
			assetTypes={ws.assetTypes ?? []}
			crew={ws.activeAssignments ?? []}
			editable={canEdit}
		/>
	)
}

export function ParametresMembresRoute() {
	const ws = useOperationWorkspace()
	if (!ws.operation) return null
	return (
		<MembresSection
			operation={ws.operation}
			organizationId={ws.operation.owningOrganizationId}
			members={ws.members}
			invitations={ws.invitations}
			joinLinks={ws.joinLinks}
			publicLinks={ws.publicLinks}
			organizations={ws.organizations}
			currentUserId={ws.currentUserId}
			myMembership={ws.myMembership}
			canManageOps={ws.canManageOps}
			isOperationAdmin={ws.isOperationAdmin}
			canSelfPromote={ws.canSelfPromote}
		/>
	)
}
