import type { MemberRow, OperationRow } from './dialogs'
import { AlertRespondersCard } from './parametres-alert-responders'
import { AlertSettingsCards } from './parametres-alertes-cards'
import { AlertSettingsValues } from './parametres-alertes-values'
import { TeamSmsCards } from './parametres-sms-cards'

// SOS et solo follows the server: an Admin changes everything, an Éditeur changes the
// Responsables d'alerte (`operation.setAlertResponders`) and reads the rest, anyone else reads it.
export function SecuriteSection({
	operation,
	members,
	canEdit,
	canEditResponders,
	isOperationAdmin,
}: {
	operation: OperationRow
	members: MemberRow[]
	canEdit: boolean
	canEditResponders: boolean
	// The team's SMS settings are an Admin's alone, even to read them.
	isOperationAdmin: boolean
}) {
	return (
		<div className="flex max-w-3xl flex-col gap-5">
			{canEdit ? (
				<AlertSettingsCards operation={operation} members={members} />
			) : (
				<>
					{canEditResponders && (
						<AlertRespondersCard operationId={operation.id} members={members} disabled={false} />
					)}
					<AlertSettingsValues operation={operation} withResponders={!canEditResponders} />
					{isOperationAdmin && <TeamSmsCards operationId={operation.id} disabled />}
				</>
			)}
		</div>
	)
}
