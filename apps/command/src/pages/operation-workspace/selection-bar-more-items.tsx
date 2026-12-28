import { MessagesSquare, Route, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'

import type { SelectionBarActionsProps } from './selection-bar-actions'

/** The entries of « ⋯ », shared with the phone's bar, which adds two before them. */
export function MoreMenuItems(props: SelectionBarActionsProps) {
	const { teams, onMoveToTeam, onNewRouting } = props
	const { t } = useTranslation()
	return (
		<>
			{teams && (
				<DropdownMenuSub>
					<DropdownMenuSubTrigger>
						<Users />
						{t('workspace.equipes.groupActions.moveToTeam')}
					</DropdownMenuSubTrigger>
					<DropdownMenuSubContent className="whitespace-nowrap">
						{teams.map((team) => (
							<DropdownMenuItem key={team.id} onSelect={() => onMoveToTeam(team.id)}>
								{team.name}
							</DropdownMenuItem>
						))}
						<DropdownMenuItem onSelect={() => onMoveToTeam(null)}>
							{t('workspace.equipes.noTeam')}
						</DropdownMenuItem>
					</DropdownMenuSubContent>
				</DropdownMenuSub>
			)}
			{onNewRouting && (
				<DropdownMenuItem onSelect={onNewRouting}>
					<Route />
					{t('workspace.equipes.groupActions.newRouting')}
				</DropdownMenuItem>
			)}
			{(teams || onNewRouting) && <DropdownMenuSeparator />}
			<DropdownMenuItem disabled={props.messageCount === 0} onSelect={props.onMessage}>
				<MessagesSquare />
				{t('workspace.equipes.groupActions.message')}
			</DropdownMenuItem>
		</>
	)
}
