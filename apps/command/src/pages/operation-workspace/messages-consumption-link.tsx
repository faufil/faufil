import type { OrganizationRole } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { isOrgAdmin } from '@/lib/authorization'

import type { RefusedFile } from './message-attachments'
import { useOptionalOperationWorkspace } from './workspace-context'

// « Voir la consommation », for an Admin of the Organisation that owns the Operation
// only: the Consommation page answers anyone else not found. The Admin of an invited
// Organisation has no role in the owning one (`myRole` null).
export function consumptionOrganizationId(
	operation: { owningOrganizationId: string | null },
	myRoleInOwner: OrganizationRole | null | undefined,
): string | null {
	if (!operation.owningOrganizationId || !isOrgAdmin(myRoleInOwner)) return null
	return operation.owningOrganizationId
}

// Under the composer, while a file waits there refused for lack of space. Outside an
// Operation's workspace (a public link), never.
export function ComposerConsumptionLink({ refused }: { refused: RefusedFile[] | undefined }) {
	const { t } = useTranslation()
	const ws = useOptionalOperationWorkspace()
	const operation = ws?.operation
	const organizationId = operation
		? consumptionOrganizationId(operation, ws.organization?.myRole)
		: null
	if (!organizationId || !refused?.some((line) => line.reason === 'storage')) return null
	return (
		<Link
			to="/organizations/$organizationId/consumption"
			params={{ organizationId }}
			className="mt-1.5 inline-block px-2 text-sm text-primary underline underline-offset-2 hover:no-underline"
		>
			{t('workspace.messages.files.seeConsumption')}
		</Link>
	)
}
