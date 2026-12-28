import { Check, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCompactLayout } from '@/lib/use-compact-layout'

import type { AssetRowItemProps } from '../asset-row-item'
import type { AssetRowContext } from '../asset-row-props'

export interface MoveToTeam {
	teams: { id: string; name: string }[]
	onMove: (teamId: string | null) => void
}

/** Set only when the panel gives its Teams, which it does for edit mode on a phone. */
export function moveToTeamFor(
	assetId: string,
	ctx: Pick<AssetRowContext, 'teams' | 'updateAsset'>,
): MoveToTeam | undefined {
	const { teams, updateAsset } = ctx
	return teams && { teams, onMove: (teamId) => updateAsset({ id: assetId, teamId }) }
}

// In edit mode on a phone, a Moyen changes Team from this menu: the
// desktop drags its card onto another Team's box instead, and shows no such button.
export function MoveToTeamButton({ asset, presentation, handlers }: AssetRowItemProps) {
	const phone = useCompactLayout()
	if (!phone || !handlers.moveToTeam) return null
	return (
		<MoveToTeamMenu
			{...handlers.moveToTeam}
			current={asset.row.teamId}
			assetName={asset.row.name}
			disabled={!presentation.canManage}
		/>
	)
}

function MoveToTeamMenu({
	teams,
	current,
	assetName,
	disabled,
	onMove,
}: MoveToTeam & {
	current: string | null
	assetName: string
	disabled: boolean
}) {
	const { t } = useTranslation()
	const choices = [...teams, { id: null, name: t('workspace.equipes.noTeam') }]
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild disabled={disabled}>
				<Button
					variant="ghost"
					size="icon-xs"
					className="shrink-0 text-muted-foreground"
					aria-label={t('workspace.equipes.moveToTeamOf', { name: assetName })}
				>
					<Users />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-auto whitespace-nowrap">
				{choices.map((team) => (
					<DropdownMenuItem
						key={team.id ?? 'none'}
						disabled={team.id === current}
						onSelect={() => onMove(team.id)}
					>
						{team.id === current ? <Check /> : <span className="size-4" />}
						{team.name}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
