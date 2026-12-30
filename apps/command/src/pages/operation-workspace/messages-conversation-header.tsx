import { Crosshair, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CrewAvatars } from '@/components/person-avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getPresenceTier, presenceCompactLabel } from '@/lib/presence'
import { cn } from '@/lib/utils'

import { useAssetLook } from './asset-look'
import type { AssetRow, TeamRow } from './dialogs'
import type { ThreadTarget } from './messages-panel-helpers'
import type { AssetPositionRow } from './messages-row-types'
import { threadNature } from './messages-thread-helpers'
import { ThreadAvatar } from './messages-thread-list'
import { useAssetHasNoUser } from './no-user'

interface MessagesConversationHeaderProps {
	target: ThreadTarget
	label: string
	teams: Array<TeamRow>
	assets: Array<AssetRow>
	positionByAssetId: Map<string, AssetPositionRow>
	onCenterOnMap: (() => void) | null
	searchQuery: string
	onSearchQueryChange: (query: string) => void
	isSearchCapped: boolean
}

// The header's context line, derived from what the Workspace already holds
// (teams/assets/positions), never a new query. `null` for the Organisation fil, which the
// maquette leaves blank. A plain function, not a hook: `t` and « Sans utilisateur » passed in.
export function resolveContextLine(
	target: ThreadTarget,
	teams: Array<TeamRow>,
	assets: Array<AssetRow>,
	positionByAssetId: Map<string, AssetPositionRow>,
	t: (key: string, options?: Record<string, unknown>) => string,
	noUser = false,
): string | null {
	if (target.targetType === 'operation') {
		// Two independent counts can't each pluralize inside one interpolated
		// string — resolved as two small sub-labels first, then composed.
		const assetsLabel = t('workspace.messages.context.assetsCount', { count: assets.length })
		const teamsLabel = t('workspace.messages.context.teamsCount', { count: teams.length })
		return t('workspace.messages.context.broadcast', { assetsLabel, teamsLabel })
	}
	if (target.targetType === 'team') {
		const count = assets.filter((asset) => asset.teamId === target.targetTeamId).length
		return t('workspace.messages.context.team', { count })
	}
	if (target.targetType === 'asset') {
		const asset = assets.find((a) => a.id === target.targetAssetId)
		const team = asset?.teamId ? teams.find((tm) => tm.id === asset.teamId) : undefined
		const position = target.targetAssetId ? positionByAssetId.get(target.targetAssetId) : undefined
		const presence = noUser
			? t('workspace.moyenLine.noUser')
			: presenceCompactLabel(t, getPresenceTier(position?.lastCapturedAt), position?.lastCapturedAt)
		return team
			? t('workspace.messages.context.asset', { teamName: team.name, presence })
			: t('workspace.messages.context.assetNoTeam', { presence })
	}
	return null
}

export function MessagesConversationHeader({
	target,
	label,
	teams,
	assets,
	positionByAssetId,
	onCenterOnMap,
	searchQuery,
	onSearchQueryChange,
	isSearchCapped,
}: MessagesConversationHeaderProps) {
	const { t } = useTranslation()
	const nature = threadNature(target)
	const noUser = useAssetHasNoUser(target.targetAssetId)
	const contextLine = resolveContextLine(target, teams, assets, positionByAssetId, t, noUser)
	const crew = useAssetLook(target.targetAssetId)?.crew // Stacked on the right
	// The search field is folded behind the magnifier button by
	// default, giving the transcript the space back; toggling the button
	// closes it without clearing an in-progress filter (so the button's own
	// active state — driven by `searchQuery` alone, not `isSearchOpen` — still
	// shows a filter is live even while collapsed). Only Échap, while the
	// field itself has focus, closes *and* clears.
	const [isSearchOpen, setIsSearchOpen] = useState(false)
	const searchInputRef = useRef<HTMLInputElement>(null)

	useEffect(() => {
		if (isSearchOpen) searchInputRef.current?.focus()
	}, [isSearchOpen])

	function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
		if (event.key !== 'Escape') return
		setIsSearchOpen(false)
		onSearchQueryChange('')
	}

	return (
		<div className="flex flex-col gap-2 border-b p-2.5">
			<div className="flex items-center gap-2">
				<ThreadAvatar nature={nature} assetId={target.targetAssetId} />
				<div className="flex min-w-0 flex-1 flex-col">
					<span className="truncate text-sm font-semibold">{label}</span>
					{contextLine && (
						<span className="truncate text-xs text-muted-foreground">{contextLine}</span>
					)}
				</div>
				{crew && <CrewAvatars crew={crew} />}
				<Button
					size="sm"
					variant="ghost"
					onClick={() => setIsSearchOpen((current) => !current)}
					aria-label={t('workspace.messages.actions.searchInThread')}
					title={t('workspace.messages.actions.searchInThread')}
					// "active" tracks whether a filter is live, same signal
					// as the `text-primary` tint below, as well as whether the field is
					// open: a screen reader must hear the same "there's a filter on"
					// state a sighted operator sees at a glance while it's collapsed.
					aria-pressed={isSearchOpen || Boolean(searchQuery.trim())}
					className={cn(searchQuery.trim() ? 'text-primary' : null)}
				>
					<Search className="size-4" />
				</Button>
				{onCenterOnMap && (
					<Button
						size="sm"
						variant="ghost"
						onClick={onCenterOnMap}
						aria-label={t('workspace.messages.actions.centerOnMap')}
						title={t('workspace.messages.actions.centerOnMap')}
					>
						<Crosshair className="size-4" />
					</Button>
				)}
			</div>
			{isSearchOpen && (
				<div className="relative">
					<Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
					<Input
						ref={searchInputRef}
						value={searchQuery}
						onChange={(event) => onSearchQueryChange(event.target.value)}
						onKeyDown={handleSearchKeyDown}
						placeholder={t('workspace.messages.actions.searchInThreadPlaceholder')}
						aria-label={t('workspace.messages.actions.searchInThread')}
						className="h-7 pl-7 text-xs"
					/>
				</div>
			)}
			{isSearchCapped && searchQuery.trim() && (
				<p className="text-[10px] text-muted-foreground">{t('workspace.messages.searchCapped')}</p>
			)}
		</div>
	)
}
