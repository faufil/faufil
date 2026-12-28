// « Reprendre des moyens » : copy an Organization's Moyens from a previous
// Operation, ticking the ones to keep. Same shape as « Depuis les modèles »
// (parametres-types-banner.tsx). Opened from « Ajouter plusieurs moyens »
// (add-assets-menu.tsx).

import { ASSET_COPY_MAX } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
	type ReuseAssetsGroup,
	groupPreview,
	groupState,
	initialSelection,
	toggleAsset,
	toggleGroup,
} from '@/lib/reuse-assets-selection'
import { useTRPC } from '@/lib/trpc'

export interface ReuseAssetsOrganization {
	id: string
	name: string
}

export function ReuseAssetsDialog({
	operationId,
	organizations,
	onClose,
}: {
	operationId: string
	organizations: ReuseAssetsOrganization[]
	onClose: () => void
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? '')
	const [chosenSourceId, setSourceId] = useState<string | null>(null)
	const [selection, setSelection] = useState<ReadonlySet<string>>(new Set())
	const [selectionFor, setSelectionFor] = useState<string | null>(null)

	const { data: sources } = useQuery(
		trpc.assetCopy.sources.queryOptions({ operationId, organizationId }),
	)
	// The most recent Operation is chosen until the user picks another one.
	const sourceOperationId = chosenSourceId ?? sources?.[0]?.id ?? null
	const { data: preview } = useQuery(
		trpc.assetCopy.preview.queryOptions(
			{ operationId, organizationId, sourceOperationId: sourceOperationId ?? '' },
			{ enabled: sourceOperationId !== null },
		),
	)
	// Ticks start over when the Operation or the Organization changes, never on a refetch.
	const previewFor = `${organizationId}:${sourceOperationId}`
	useEffect(() => {
		if (!preview || selectionFor === previewFor) return
		setSelection(initialSelection(preview))
		setSelectionFor(previewFor)
	}, [preview, previewFor, selectionFor])

	const copy = useMutation(
		trpc.assetCopy.copy.mutationOptions({
			onSuccess: () => {
				for (const key of [
					trpc.asset.list.queryKey({ operationId }),
					trpc.team.list.queryKey({ operationId }),
					trpc.assetType.list.queryKey({ operationId }),
					trpc.assetCopy.pathKey(),
				]) {
					queryClient.invalidateQueries({ queryKey: key })
				}
				onClose()
			},
		}),
	)

	const groups = preview ? groupPreview(preview) : []
	const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

	return (
		<Dialog open onOpenChange={(next) => !next && onClose()}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{t('workspace.parametres.reuseAssets.open')}</DialogTitle>
				</DialogHeader>
				{organizations.length > 1 && (
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="reuse-assets-organization">
							{t('workspace.parametres.reuseAssets.organization')}
						</Label>
						<Select
							id="reuse-assets-organization"
							value={organizationId}
							onChange={(event) => {
								setOrganizationId(event.target.value)
								setSourceId(null)
							}}
						>
							{organizations.map((organization) => (
								<option key={organization.id} value={organization.id}>
									{organization.name}
								</option>
							))}
						</Select>
					</div>
				)}
				{sources?.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						{t('workspace.parametres.reuseAssets.noSource')}
					</p>
				) : (
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="reuse-assets-source">
							{t('workspace.parametres.reuseAssets.operation')}
						</Label>
						<Select
							id="reuse-assets-source"
							value={sourceOperationId ?? ''}
							onChange={(event) => setSourceId(event.target.value)}
						>
							{sources?.map((source) => (
								<option key={source.id} value={source.id}>
									{`${source.name} · ${dateFormat.format(new Date(source.date))}`}
								</option>
							))}
						</Select>
					</div>
				)}
				<div className="flex max-h-96 flex-col gap-3 overflow-y-auto">
					{groups.map((group) => (
						<PreviewGroup
							key={group.key}
							group={group}
							selection={selection}
							onToggleGroup={() => setSelection(toggleGroup(selection, group))}
							onToggleAsset={(id) => setSelection(toggleAsset(selection, id))}
						/>
					))}
				</div>
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						{t('common.cancel')}
					</Button>
					<CopyButton
						count={selection.size}
						// Ticks from another Operation or Organization must not reach this source.
						disabled={copy.isPending || !sourceOperationId || selectionFor !== previewFor}
						onCopy={() =>
							sourceOperationId &&
							copy.mutate({
								operationId,
								organizationId,
								sourceOperationId,
								assetIds: [...selection],
							})
						}
					/>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

// The server copies at most ASSET_COPY_MAX Moyens at once. Above that the button stays
// focusable (aria-disabled) so its tooltip can be read.
function CopyButton({
	count,
	disabled,
	onCopy,
}: {
	count: number
	disabled: boolean
	onCopy: () => void
}) {
	const { t } = useTranslation()
	const tooMany = count > ASSET_COPY_MAX
	const button = (
		<Button
			disabled={disabled || count === 0}
			aria-disabled={tooMany || undefined}
			className={tooMany ? 'cursor-not-allowed opacity-50' : undefined}
			onClick={() => !tooMany && onCopy()}
		>
			{t('workspace.parametres.reuseAssets.copy', { count })}
		</Button>
	)
	if (!tooMany) return button
	return (
		<Tooltip>
			<TooltipTrigger asChild>{button}</TooltipTrigger>
			<TooltipContent>
				{t('workspace.parametres.reuseAssets.tooMany', { max: ASSET_COPY_MAX })}
			</TooltipContent>
		</Tooltip>
	)
}

function PreviewGroup({
	group,
	selection,
	onToggleGroup,
	onToggleAsset,
}: {
	group: ReuseAssetsGroup
	selection: ReadonlySet<string>
	onToggleGroup: () => void
	onToggleAsset: (id: string) => void
}) {
	const { t } = useTranslation()
	const state = groupState(selection, group)
	return (
		<section className="flex flex-col gap-1">
			<label className="flex cursor-pointer items-center gap-2 px-2 py-1 text-sm font-semibold">
				<input
					type="checkbox"
					checked={state === 'all'}
					ref={(input) => {
						if (input) input.indeterminate = state === 'some'
					}}
					onChange={onToggleGroup}
				/>
				<Users className="size-4 text-muted-foreground" />
				{group.teamName ?? t('assets.noTeam')}
			</label>
			<ul className="flex flex-col">
				{group.assets.map((asset) => {
					const Icon = ICON_COMPONENTS[asset.typeIcon] ?? ICON_COMPONENTS.Truck
					return (
						<li key={asset.id}>
							<label className="flex cursor-pointer items-center gap-3 rounded-md py-1.5 pr-2 pl-8 text-sm hover:bg-accent">
								<input
									type="checkbox"
									checked={selection.has(asset.id)}
									onChange={() => onToggleAsset(asset.id)}
								/>
								{Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
								<span className="flex-1 truncate">{asset.name}</span>
								<span className="truncate text-muted-foreground">{asset.typeName}</span>
								{asset.alreadyPresent && (
									<span className="text-xs text-muted-foreground">
										{t('workspace.parametres.reuseAssets.alreadyPresent')}
									</span>
								)}
							</label>
						</li>
					)
				})}
			</ul>
		</section>
	)
}
