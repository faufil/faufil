import { Ellipsis } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MemberIdentity } from '@/components/member-identity'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { MemberRow } from './member-dialogs'
import { MemberRoleSelect } from './member-role-select'

// The Personnes table on a phone: one row per person, the role beside the name,
// the rest of the columns under it, the sessions and the removal in ⋯.
export function PhoneMemberList({
	members,
	organizationId,
	currentUserId,
	isAdmin,
	onViewSessions,
	onRemove,
}: {
	members: MemberRow[]
	organizationId: string
	currentUserId: string | undefined
	isAdmin: boolean
	onViewSessions: (member: MemberRow) => void
	onRemove: (member: MemberRow) => void
}) {
	const { t } = useTranslation()
	return (
		<ul className="divide-y divide-border">
			{members.map((member) => {
				const isSelf = member.userId === currentUserId
				return (
					<li key={member.userId} className="flex items-center gap-2 py-2.5 pr-1 pl-4">
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<MemberIdentity
								member={member}
								selfLabel={isSelf ? t('organizationMembers.you') : null}
								agentDetail={
									member.agentCreatedByName
										? t('organizationMembers.agents.createdBy', {
												name: member.agentCreatedByName,
											})
										: t('organizationMembers.agents.createdByUnknown')
								}
							/>
							<span className="pl-11 text-sm text-muted-foreground">
								{member.operations.length === 0
									? t('organizationMembers.noOperation')
									: t('organizationMembers.operationCount', { count: member.operations.length })}
							</span>
						</div>
						<MemberRoleSelect organizationId={organizationId} member={member} disabled={!isAdmin} />
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon"
									className="size-11 shrink-0"
									aria-label={t('organizationMembers.actions', { name: member.userName })}
									disabled={!isAdmin}
								>
									<Ellipsis />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem onSelect={() => onViewSessions(member)}>
									{t('organizationMembers.viewSessionsMenu')}
								</DropdownMenuItem>
								{!isSelf && (
									<DropdownMenuItem variant="destructive" onSelect={() => onRemove(member)}>
										{t('organizationMembers.remove')}
									</DropdownMenuItem>
								)}
							</DropdownMenuContent>
						</DropdownMenu>
					</li>
				)
			})}
		</ul>
	)
}
