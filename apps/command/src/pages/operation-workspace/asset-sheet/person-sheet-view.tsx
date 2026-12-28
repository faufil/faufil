import type { AssetSheetPerson } from '@faufil/domain'
import { formatDistanceMeters } from '@faufil/domain'
import { formatAgeSince } from '@faufil/i18n'
import { ArrowLeft, ArrowRightLeft, type LucideIcon } from 'lucide-react'
import { type Ref, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PersonAvatar } from '@/components/person-avatar'
import { Button } from '@/components/ui/button'
import { formatClockTime } from '@/lib/operation-planned-end'

import { AssignPicker, type AssignPickerHandler } from '../assign-picker'
import { SheetFact, SheetFacts, SheetSection } from './asset-sheet-parts'
import { BatteryCurve } from './battery-curve'

// The sheet of a person, over the sheet of the Moyen it was opened
// from (maquette 2203, capture 04). What the viewer may not see comes as null from the
// server, and its line or block is then absent.

export interface PersonSheetCrew {
	assetId: string
	name: string
	icon: LucideIcon
	startedAt: Date
	endedAt: Date | null
	// Null when the Moyen is no longer in Pilotage (a deleted temporary Moyen).
	onOpen: (() => void) | null
}

export interface PersonSheetViewProps {
	now: Date
	person: Omit<AssetSheetPerson, 'assets'>
	image: string | null
	// The Moyen « ← » goes back to.
	backLabel: string
	onBack: () => void
	// Null for an Observateur, to whom the past of an Operation is not shown.
	crews: PersonSheetCrew[] | null
	onViewPositions: (() => void) | null
	// « Changer de moyen », the « Affecter » list of an unassigned member; null hides it.
	changeAsset: AssignPickerHandler | null
	titleRef?: Ref<HTMLHeadingElement>
}

export function PersonSheetView(props: PersonSheetViewProps) {
	const { person, crews, changeAsset } = props
	const { t } = useTranslation()
	const role = person.role ? t(`operationMembers.role.${person.role}`) : null
	const subtitle = [role, person.email].filter(Boolean).join(', ')
	return (
		<div className="absolute inset-0 overflow-y-auto bg-background" data-testid="person-sheet">
			<div className="space-y-3 border-b px-4 pt-3 pb-3">
				<Button
					variant="ghost"
					size="xs"
					className="-ms-2 max-w-full text-muted-foreground"
					onClick={props.onBack}
				>
					<ArrowLeft />
					<span className="truncate">{props.backLabel}</span>
				</Button>
				<div className="flex items-center gap-3">
					<PersonAvatar name={person.name} image={props.image} className="size-11 text-sm" />
					<div className="min-w-0 flex-1">
						<h2
							ref={props.titleRef}
							tabIndex={-1}
							className="truncate text-base font-semibold outline-none"
						>
							{person.name}
						</h2>
						{subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
					</div>
				</div>
			</div>
			<PersonPhone {...props} />
			{crews && crews.length > 0 && <PersonCrews crews={crews} />}
			{changeAsset && (
				<div className="px-4 py-3">
					<ChangeAssetButton handler={changeAsset} />
				</div>
			)}
		</div>
	)
}

function PersonPhone({ now, person, onViewPositions }: PersonSheetViewProps) {
	const { t, i18n } = useTranslation()
	const last = person.lastPosition
	const battery = last?.batteryLevel
	return (
		<SheetSection
			title={t('workspace.personSheet.phone')}
			action={
				onViewPositions && {
					label: t('workspace.personSheet.viewPositions'),
					onClick: onViewPositions,
				}
			}
		>
			{last ? (
				<SheetFacts>
					<SheetFact label={t('workspace.personSheet.lastPosition')}>
						{t('workspace.assetSheet.ago', { age: formatAgeSince(t, last.capturedAt, now) })}
					</SheetFact>
					<SheetFact label={t('workspace.assetSheet.accuracy')}>
						{formatDistanceMeters(last.accuracy, i18n.language)}
					</SheetFact>
					{battery != null && (
						<SheetFact label={t('workspace.assetSheet.battery')}>
							{t('workspace.assetSheet.percent', { percent: Math.round(battery) })}
						</SheetFact>
					)}
				</SheetFacts>
			) : (
				<p className="text-sm text-muted-foreground">{t('workspace.assetSheet.noPosition')}</p>
			)}
			{person.batteryHistory && <BatteryCurve readings={person.batteryHistory} />}
		</SheetSection>
	)
}

function PersonCrews({ crews }: { crews: PersonSheetCrew[] }) {
	const { t, i18n } = useTranslation()
	const clock = (date: Date) => formatClockTime(date, i18n.language)
	return (
		<SheetSection title={t('workspace.personSheet.assets')}>
			<ul className="-mx-2 space-y-0.5">
				{crews.map((crew) => {
					const Icon = crew.icon
					const span = crew.endedAt
						? t('workspace.assetSheet.tripSpan', {
								start: clock(crew.startedAt),
								end: clock(crew.endedAt),
							})
						: t('workspace.assetSheet.tripSince', { start: clock(crew.startedAt) })
					const body = (
						<>
							<span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted">
								<Icon className="size-4" aria-hidden />
							</span>
							<span className="min-w-0 flex-1 truncate">{crew.name}</span>
							<span className="shrink-0 text-muted-foreground">{span}</span>
						</>
					)
					const line = 'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm'
					return (
						<li key={`${crew.assetId}-${crew.startedAt.getTime()}`}>
							{crew.onOpen ? (
								<button type="button" className={`${line} hover:bg-muted`} onClick={crew.onOpen}>
									{body}
								</button>
							) : (
								<div className={line}>{body}</div>
							)}
						</li>
					)
				})}
			</ul>
		</SheetSection>
	)
}

function ChangeAssetButton({ handler }: { handler: AssignPickerHandler }) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	const label = t('workspace.personSheet.changeAsset')
	return (
		<AssignPicker open={open} onOpenChange={setOpen} handler={handler} label={label}>
			<Button variant="outline" size="sm">
				<ArrowRightLeft />
				{label}
			</Button>
		</AssignPicker>
	)
}
