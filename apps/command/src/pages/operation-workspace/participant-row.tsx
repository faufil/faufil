import { Ellipsis } from 'lucide-react'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'

import { MemberIdentity, useAgentRoleLabel } from '@/components/member-identity'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { MemberRow } from './dialogs'
import type { ParticipantMoyen } from './operation-members-filter'
import { MemberRoleMenu } from './operation-role-menu'

// One row of the Participants table (operation-members-table.tsx).
export type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>

export interface ParticipantMoyenView extends ParticipantMoyen {
	Icon: IconComponent
}

function MoyenCell({ moyen }: { moyen: ParticipantMoyenView | null }) {
	const { t } = useTranslation()
	if (!moyen) return <span className="text-muted-foreground">{t('operationMembers.noMoyen')}</span>
	const { Icon } = moyen
	return (
		<span className="inline-flex items-center gap-1.5">
			<Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
			<span className="truncate">{moyen.assetName}</span>
		</span>
	)
}

export function ParticipantRow({
	operationId,
	member,
	organizationName,
	moyen,
	isSelf,
	canManage,
	onlyAdmin,
	onRemove,
}: {
	operationId: string
	member: MemberRow
	// Undefined when every Participant comes from the same Organisation.
	organizationName: string | null | undefined
	moyen: ParticipantMoyenView | null
	isSelf: boolean
	canManage: boolean
	onlyAdmin: boolean
	onRemove: () => void
}) {
	const { t } = useTranslation()
	const agentRoleLabel = useAgentRoleLabel()
	return (
		<tr className="border-t border-border">
			<td className="px-4 py-2.5">
				<MemberIdentity
					member={member}
					selfLabel={isSelf ? t('operationMembers.you') : null}
					agentDetail={agentRoleLabel(member.agentOrganizationRole)}
				/>
			</td>
			{organizationName !== undefined && (
				<td className="max-w-48 truncate px-4 py-2.5">
					{organizationName ?? (
						<span className="text-muted-foreground">{t('operationMembers.noOrganization')}</span>
					)}
				</td>
			)}
			<td className="px-4 py-2.5">
				<MoyenCell moyen={moyen} />
			</td>
			<td className="px-4 py-2.5">
				{canManage ? (
					<MemberRoleMenu {...{ operationId, member, isSelf, onlyAdmin }} />
				) : (
					// No control for a person who can't change it.
					<span className="px-3">{t(`operationMembers.role.${member.role}`)}</span>
				)}
			</td>
			<td className="px-2 py-2.5 text-right">
				{canManage && !isSelf && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label={t('operationMembers.actions', { name: member.userName })}
								disabled={onlyAdmin}
								title={onlyAdmin ? t('operationMembers.onlyAdmin') : undefined}
							>
								<Ellipsis />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem variant="destructive" onSelect={onRemove}>
								{t('operationMembers.remove')}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</td>
		</tr>
	)
}
