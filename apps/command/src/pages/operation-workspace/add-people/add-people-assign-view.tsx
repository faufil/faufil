import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { NEW_TEMPORARY_ASSET, assetSectionsForMember } from '../assign-picker-options'
import type { AssetRow, TeamRow } from '../dialogs'
import type { ActionOutcome } from './action-error'

// (capture 10) — « Affecter » from a line: the Moyens by Team, in the panel's
// order, with their crew, then « Nouveau moyen à son nom ». Same lists as assigning without a drag.
export function AddPeopleAssignView({
	teams,
	assets,
	crewByAsset,
	onPick,
	onDone,
}: {
	teams: TeamRow[]
	assets: AssetRow[]
	crewByAsset: ReadonlyMap<string, string[]>
	onPick: (target: string) => Promise<ActionOutcome | null>
	onDone: () => void
}) {
	const { t } = useTranslation()
	const [busy, setBusy] = useState(false)
	const [assetGone, setAssetGone] = useState(false)
	const sections = assetSectionsForMember({
		teams,
		assets,
		labels: {
			unassigned: '',
			onBoard: '',
			onAsset: () => '',
			noTeam: t('workspace.equipes.noTeam'),
			newTemporaryAsset: t('workspace.addPeople.newAssetForPerson'),
		},
	}).filter((section) => !section.sticky)

	async function pick(target: string) {
		setBusy(true)
		const outcome = await onPick(target)
		setBusy(false)
		if (outcome === null) onDone()
		else setAssetGone(outcome === 'stale')
	}

	return (
		<>
			<div className="flex-1 overflow-y-auto px-5 pb-2">
				{assetGone && (
					<output className="block py-2 text-sm text-destructive">
						{t('workspace.addPeople.assetGone')}
					</output>
				)}
				{sections.map((section) => (
					<section key={section.key} className="pt-3">
						<h3 className="pb-1 text-xs font-medium text-muted-foreground uppercase">
							{section.title}
						</h3>
						<ul>
							{section.options.map((option) => (
								<li key={option.value}>
									<button
										type="button"
										disabled={busy}
										className="flex w-full items-center gap-3 rounded-md px-1 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted"
										onClick={() => void pick(option.value)}
									>
										<span className="flex-1 truncate">{option.label}</span>
										<span className="truncate text-xs text-muted-foreground">
											{(crewByAsset.get(option.value) ?? []).join(', ')}
										</span>
									</button>
								</li>
							))}
						</ul>
					</section>
				))}
			</div>
			<div className="border-t px-5 py-3">
				<Button
					variant="outline"
					className="w-full"
					disabled={busy}
					onClick={() => void pick(NEW_TEMPORARY_ASSET)}
				>
					<UserPlus />
					{t('workspace.addPeople.newAssetForPerson')}
				</Button>
			</div>
		</>
	)
}
