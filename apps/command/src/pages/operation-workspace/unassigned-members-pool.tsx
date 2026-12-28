import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import type { UserPresence } from './asset-row-item'
import type { AssignPickerHandler } from './assign-picker'
import type { MemberRow } from './dialogs/rows'
import { PoolMemberRow } from './pool-member-row'

// Edit mode's pool of Members with no active Assignment anywhere:
// drag one onto a Moyen or zone, or « Affecter » it. « Ajouter un utilisateur »
// opens « Ajouter des personnes », the header's window.
export function UnassignedMembersPool({
	unassignedMembers,
	presenceByUser,
	onAddMember,
	assignMember,
}: {
	unassignedMembers: MemberRow[]
	presenceByUser: Map<string, UserPresence>
	onAddMember: ((trigger: HTMLElement) => void) | null
	assignMember?: (userId: string) => AssignPickerHandler | null
}) {
	const { t } = useTranslation()

	return (
		<div className="flex flex-col gap-1.5">
			<div className="flex items-center justify-between">
				<h4 className="text-xs font-medium text-muted-foreground uppercase">
					{t('workspace.equipes.unassignedMembers')}
				</h4>
				{onAddMember && (
					<Button size="sm" variant="outline" onClick={(event) => onAddMember(event.currentTarget)}>
						{t('workspace.equipes.addMember')}
					</Button>
				)}
			</div>
			<div className="flex flex-col gap-1 rounded-lg bg-muted/40 p-1.5">
				{unassignedMembers.length === 0 ? (
					<p className="px-1 py-1 text-xs text-muted-foreground">
						{t('workspace.equipes.noUnassignedMembers')}
					</p>
				) : (
					unassignedMembers.map((member) => (
						<PoolMemberRow
							key={member.userId}
							member={member}
							lastCapturedAt={presenceByUser.get(member.userId)?.capturedAt}
							assign={assignMember?.(member.userId)}
						/>
					))
				)}
			</div>
		</div>
	)
}
