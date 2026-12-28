import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import { statusChip } from '@/lib/status-badge-style'
import { useCompactLayout } from '@/lib/use-compact-layout'

import type { AssetRow, TeamRow } from './dialogs'
import { RowMenu } from './parametres-row-menu'
import { PhoneAssetLine } from './phone/phone-member-rows'

// The rows of Paramètres › Moyens et équipes (parametres-moyens-equipes-section.tsx).

// One Moyen: its Type's icon and name, its crew, its Statut and, for a manager, its menu.
export function AssetLine(props: ComponentProps<typeof PhoneAssetLine>) {
	const { asset, assetType, status, crewNames, menu } = props
	const { t } = useTranslation()
	const compact = useCompactLayout()
	if (compact) return <PhoneAssetLine {...props} />
	// An unrecognized icon key (down-level app version, see @faufil/domain's
	// icon.ts) must fall back the same as a known Type, never render `undefined`.
	const Icon = assetType ? (ICON_COMPONENTS[assetType.icon] ?? ICON_COMPONENTS.Truck) : null
	return (
		<div className="grid grid-cols-[2fr_1fr_1.5fr_1fr_2.5rem] items-center gap-3 border-b border-border px-4 py-2 text-sm last:border-b-0">
			<div className="flex min-w-0 items-center gap-2">
				{Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
				<span className="truncate font-medium">{asset.name}</span>
			</div>
			<span className="truncate text-muted-foreground">{assetType?.name}</span>
			<span className="truncate text-muted-foreground">
				{crewNames?.join(', ') ?? t('workspace.parametres.moyensEquipes.noCrew')}
			</span>
			<div>
				{status && (
					<Badge {...statusChip(status.color, 'border-transparent text-[10px]')}>
						{status.label}
					</Badge>
				)}
			</div>
			{menu || <span />}
		</div>
	)
}

// A search with nothing found.
export function NoMoyenFound({ query, onClear }: { query: string; onClear: () => void }) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card py-10 text-sm">
			<p className="font-medium">{t('workspace.parametres.moyensEquipes.noMatchFor', { query })}</p>
			<Button type="button" variant="outline" size="sm" onClick={onClear}>
				{t('workspace.parametres.moyensEquipes.clearSearch')}
			</Button>
		</div>
	)
}

export function AssetMenu({
	asset,
	teams,
	onEdit,
	onMove,
	onDelete,
}: {
	asset: AssetRow
	teams: TeamRow[]
	onEdit: () => void
	onMove: (teamId: string | null) => void
	onDelete: () => void
}) {
	const { t } = useTranslation()
	return (
		<RowMenu label={t('workspace.parametres.moyensEquipes.actions', { name: asset.name })}>
			<DropdownMenuItem onSelect={onEdit}>{t('common.edit')}</DropdownMenuItem>
			<DropdownMenuSub>
				<DropdownMenuSubTrigger>
					{t('workspace.parametres.moyensEquipes.moveTo')}
				</DropdownMenuSubTrigger>
				<DropdownMenuSubContent>
					{teams
						.filter((team) => team.id !== asset.teamId)
						.map((team) => (
							<DropdownMenuItem key={team.id} onSelect={() => onMove(team.id)}>
								{team.name}
							</DropdownMenuItem>
						))}
					{asset.teamId && (
						<DropdownMenuItem onSelect={() => onMove(null)}>{t('assets.noTeam')}</DropdownMenuItem>
					)}
				</DropdownMenuSubContent>
			</DropdownMenuSub>
			<DropdownMenuSeparator />
			<DropdownMenuItem variant="destructive" onSelect={onDelete}>
				{t('common.delete')}
			</DropdownMenuItem>
		</RowMenu>
	)
}

// The column headers, not on a phone, where each row says it all.
export function AssetLinesHead() {
	const { t } = useTranslation()
	if (useCompactLayout()) return null
	return (
		<div className="grid grid-cols-[2fr_1fr_1.5fr_1fr_2.5rem] gap-3 border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground">
			<span>{t('workspace.parametres.moyensEquipes.columnAsset')}</span>
			<span>{t('assets.type')}</span>
			<span>{t('workspace.parametres.moyensEquipes.columnCrew')}</span>
			<span>{t('assets.status')}</span>
			<span />
		</div>
	)
}
