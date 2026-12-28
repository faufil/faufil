import { QrCode, UserPlus } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { useAddPeopleWindow } from './add-people/use-add-people-window'
import { useOperationWorkspace } from './workspace-context'

const NO_HIDDEN_ASSETS: ReadonlySet<string> = new Set()

// Pilotage's « Ajouter des personnes » window, opened under the button and
// aligned on its right edge. The primary button beside the Participants title,
// and « Créer un QR code » in the empty Invitations tab, which opens it on its QR code.
// Nothing at all for a person who can't add anyone, or on a read-only Operation.
// `onOpenChange` lets the owner keep this component mounted while its window is open.
export function ParticipantsAddPeople({
	view = 'list',
	onOpenChange,
}: {
	view?: 'list' | 'qr'
	onOpenChange?: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const ws = useOperationWorkspace()
	const addPeople = useAddPeopleWindow({
		operationId: ws.operationId,
		owningOrganizationId: ws.operation?.owningOrganizationId ?? '',
		myMembership: ws.myMembership,
		isAdmin: ws.isOperationAdmin,
		organizations: ws.organizations ?? [],
		members: ws.members ?? [],
		activeAssignments: ws.activeAssignments ?? [],
		assets: ws.assets ?? [],
		teams: ws.teams ?? [],
		hiddenAssetIds: NO_HIDDEN_ASSETS,
		canManage: ws.canManageOps && !!ws.operation?.owningOrganizationId,
		isReadOnlyViewer: ws.readOnly,
		placement: 'below',
		initialView: view,
	})
	const open = addPeople.trigger?.open ?? false
	// biome-ignore lint/correctness/useExhaustiveDependencies: only the open state matters.
	useEffect(() => {
		onOpenChange?.(open)
	}, [open])
	if (!addPeople.openFrom) return null
	const openFrom = addPeople.openFrom

	return (
		<div ref={addPeople.anchorRef} className="flex items-center justify-end">
			<Button
				size={view === 'qr' ? 'sm' : 'default'}
				aria-expanded={open}
				onClick={(event) => openFrom(event.currentTarget)}
			>
				{view === 'qr' ? <QrCode /> : <UserPlus />}
				{t(view === 'qr' ? 'operationMembers.createQr' : 'workspace.addPeople.title')}
			</Button>
			{addPeople.element}
		</div>
	)
}
