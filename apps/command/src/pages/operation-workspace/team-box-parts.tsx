import type { TFunction } from 'i18next'
import { MessageSquare, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import type { TeamRow } from './dialogs'

function teamAvailabilityLabel(
	t: TFunction,
	team: TeamRow | null,
	availability: { available: number; total: number },
): string {
	return team
		? t('workspace.equipes.teamAvailable', availability)
		: t('workspace.equipes.teamCount', { count: availability.total })
}

export function TeamHeaderAction({
	editMode,
	hasTeam,
	onMessage,
	onDeleteTeam,
}: {
	editMode: boolean
	hasTeam: boolean
	onMessage?: (() => void) | null
	onDeleteTeam?: () => void
}) {
	const { t } = useTranslation()
	if (!editMode && onMessage) {
		return (
			<Button
				variant="ghost"
				size="icon-xs"
				aria-label={t('workspace.messages.action')}
				onClick={onMessage}
			>
				<MessageSquare />
			</Button>
		)
	}
	if (editMode && hasTeam && onDeleteTeam) {
		return (
			<Button variant="ghost" size="icon-xs" aria-label={t('common.delete')} onClick={onDeleteTeam}>
				<Trash2 />
			</Button>
		)
	}
	return null
}

function TeamSelectAll({
	teamName,
	assetIds,
	selectedAssetIds,
	onToggleSelect,
}: {
	teamName: string
	assetIds: string[]
	selectedAssetIds: Set<string>
	onToggleSelect: (assetId: string) => void
}) {
	const { t } = useTranslation()
	const selectedCount = assetIds.filter((id) => selectedAssetIds.has(id)).length
	const allSelected = assetIds.length > 0 && selectedCount === assetIds.length
	const someSelected = selectedCount > 0 && !allSelected

	// Toggles every Moyen of this Team to the same target
	// state at once: select-all unless every one is already selected, in which
	// case deselect-all. Only calls the per-asset toggle for ids that actually
	// need to flip, so the mixed (indeterminate) case moves the whole group to
	// "all selected" in one click rather than toggling each independently.
	function handleToggleAll() {
		const nextSelected = !allSelected
		for (const id of assetIds) {
			if (selectedAssetIds.has(id) !== nextSelected) onToggleSelect(id)
		}
	}

	return (
		<input
			type="checkbox"
			checked={allSelected}
			aria-checked={someSelected ? 'mixed' : allSelected}
			ref={(element) => {
				if (element) element.indeterminate = someSelected
			}}
			onChange={handleToggleAll}
			aria-label={t('workspace.equipes.selectAllInTeam', { team: teamName })}
		/>
	)
}

export function TeamTitle({
	team,
	editMode,
	assetIds,
	availability,
	selectedAssetIds,
	onToggleSelect,
}: {
	team: TeamRow | null
	editMode: boolean
	assetIds: string[]
	availability: { available: number; total: number }
	selectedAssetIds: Set<string>
	onToggleSelect: (assetId: string) => void
}) {
	const { t } = useTranslation()
	const teamName = team?.name ?? t('workspace.equipes.noTeam')
	const hasAssets = assetIds.length > 0
	return (
		<>
			{!editMode && hasAssets && (
				<TeamSelectAll
					teamName={teamName}
					assetIds={assetIds}
					selectedAssetIds={selectedAssetIds}
					onToggleSelect={onToggleSelect}
				/>
			)}
			<h4 className="text-xs font-medium text-muted-foreground uppercase">
				{teamName}
				{hasAssets && (
					<span className="font-normal normal-case" data-testid="team-availability">
						{' · '}
						{teamAvailabilityLabel(t, team, availability)}
					</span>
				)}
			</h4>
		</>
	)
}
