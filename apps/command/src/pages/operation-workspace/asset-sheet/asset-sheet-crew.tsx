import { BatteryMedium, UserPlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PersonAvatar } from '@/components/person-avatar'
import { Button } from '@/components/ui/button'
import { isLowBattery } from '@/lib/moyen-secondary-line'
import { formatClockTime } from '@/lib/operation-planned-end'
import { cn } from '@/lib/utils'

import { SheetSection } from './asset-sheet-parts'
import type { AssetSheetNowActions, AssetSheetNowData } from './asset-sheet-types'

// « Équipage » of a Moyen's sheet. A line opens the person's own sheet.

export function AssetSheetCrew({
	crew,
	actions: { assignPerson, onOpenPerson },
}: {
	crew: AssetSheetNowData['crew']
	actions: Pick<AssetSheetNowActions, 'assignPerson' | 'onOpenPerson'>
}) {
	const { t, i18n } = useTranslation()
	const title = t('workspace.assetSheet.crew')
	if (crew.length === 0) {
		return (
			<SheetSection title={title}>
				<p className="text-sm text-muted-foreground">{t('workspace.assetSheet.nobodyAboard')}</p>
				{assignPerson?.(
					<Button variant="outline" size="sm" className="mt-2">
						<UserPlus />
						{t('workspace.equipes.assignPerson')}
					</Button>,
				)}
			</SheetSection>
		)
	}
	return (
		<SheetSection
			title={title}
			trailing={assignPerson?.(
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t('workspace.equipes.assignPerson')}
					title={t('workspace.equipes.assignPerson')}
				>
					<UserPlus />
				</Button>,
			)}
		>
			<ul className="space-y-2">
				{crew.map((member) => (
					<li key={member.userId} className="flex items-center gap-3 text-sm">
						<CrewMemberLine
							member={member}
							onOpen={onOpenPerson ? () => onOpenPerson(member.userId) : null}
						>
							<PersonAvatar name={member.name} image={member.image} />
							<div className="min-w-0 flex-1">
								<p className="truncate">{member.name}</p>
								<p className="text-xs text-muted-foreground">
									{t('workspace.assetSheet.aboardSince', {
										time: formatClockTime(member.since, i18n.language),
									})}
								</p>
							</div>
						</CrewMemberLine>
						{member.battery != null && (
							<span
								className={cn(
									'flex items-center gap-1 text-xs text-muted-foreground',
									isLowBattery(member.battery) && 'font-semibold text-red-700 dark:text-red-300',
								)}
								title={t('workspace.assetSheet.battery')}
							>
								<BatteryMedium className="size-3.5" aria-hidden />
								{t('workspace.assetSheet.percent', { percent: member.battery })}
							</span>
						)}
					</li>
				))}
			</ul>
		</SheetSection>
	)
}

// The person's photo, name and time aboard: a button to their sheet when it can open.
function CrewMemberLine({
	member,
	onOpen,
	children,
}: {
	member: AssetSheetNowData['crew'][number]
	onOpen: (() => void) | null
	children: ReactNode
}) {
	const { t } = useTranslation()
	const className = 'flex min-w-0 flex-1 items-center gap-3 rounded-md text-left'
	if (!onOpen) return <div className={className}>{children}</div>
	return (
		<button
			type="button"
			className={cn(className, '-m-1 p-1 hover:bg-muted')}
			aria-label={t('workspace.personSheet.open', { name: member.name })}
			onClick={onOpen}
		>
			{children}
		</button>
	)
}
