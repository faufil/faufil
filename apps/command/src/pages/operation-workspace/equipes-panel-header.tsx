import { Check, Pencil } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { HelpHint } from '@/components/ui/help-hint'

import { AddPeopleButton, type AddPeopleTrigger } from './add-people/add-people-button'
import { CreateTeamDialog } from './dialogs'
import { DisplayMenu, FiltersButton } from './equipes-header-controls'

// Two distinct headers: editing is a whole different mode
// of this panel, not a decoration on the viewing header. It is a local panel state,
// with no rail entry or URL segment of its own.
export function EquipesPanelHeader({
	editMode,
	canManage,
	operationId,
	organizationId,
	assetCount,
	allExpanded,
	onEndEditMode,
	onStartEditMode,
	onToggleExpandAll,
	compact,
	onToggleCompact,
	filters,
	addPeople,
}: {
	editMode: boolean
	canManage: boolean
	operationId: string
	organizationId: string
	assetCount: number
	allExpanded: boolean
	onEndEditMode: () => void
	onStartEditMode: () => void
	onToggleExpandAll: () => void
	// The compact view shows no crew, so « Déplier » leaves with it.
	compact: boolean
	onToggleCompact: () => void
	// The filter zone's state lives in the panel: it survives a round trip
	// through edit mode, whose header has no « Filtres ».
	filters: {
		open: boolean
		activeCount: number
		onToggle: () => void
		buttonRef?: Ref<HTMLButtonElement>
	}
	addPeople?: AddPeopleTrigger | null
}) {
	const { t } = useTranslation()

	if (editMode) {
		return (
			<div className="flex items-center justify-between border-b px-3 py-2">
				{/* (capture 6) — the title alone, no subtitle. */}
				<h3 className="flex items-center gap-1.5 text-sm font-semibold">
					{t('workspace.equipes.editModeTitle')}
					{/* The glossary moved here from the freshness chip on every row,
					whose action overlay swallowed its clicks. */}
					<HelpHint term="fraicheur" />
				</h3>
				<div className="flex items-center gap-1.5">
					{canManage && (
						<CreateTeamDialog
							operationId={operationId}
							organizationId={organizationId}
							triggerLabel={t('workspace.equipes.newTeam')}
							triggerVariant="outline"
							disabled={!canManage}
						/>
					)}
					{/* The way out is the panel's one primary action, labelled. */}
					<Button size="sm" onClick={onEndEditMode}>
						<Check />
						{t('workspace.equipes.endEditMode')}
					</Button>
				</div>
			</div>
		)
	}

	return (
		<div className={`flex items-center gap-1.5 border-b px-3 ${compact ? 'py-1' : 'py-2'}`}>
			<h3 className="mr-auto text-sm font-semibold">{t('workspace.tabs.equipes')}</h3>
			{/* No « Filtres » without a Moyen to filter. */}
			{assetCount > 0 && (
				<FiltersButton
					compact={compact}
					open={filters.open}
					activeCount={filters.activeCount}
					onToggle={filters.onToggle}
					buttonRef={filters.buttonRef}
				/>
			)}
			{addPeople && <AddPeopleButton trigger={addPeople} compact={compact} />}
			{canManage && (
				// Labelled, the sole entry point into edit mode.
				<Button variant="outline" size={compact ? 'xs' : 'sm'} onClick={onStartEditMode}>
					<Pencil />
					{t('common.edit')}
				</Button>
			)}
			<DisplayMenu
				compact={compact}
				showExpand={assetCount > 0 && !compact}
				allExpanded={allExpanded}
				onToggleExpand={onToggleExpandAll}
				onToggleCompact={onToggleCompact}
			/>
		</div>
	)
}
