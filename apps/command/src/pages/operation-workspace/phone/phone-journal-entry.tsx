import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { journalEntryTime } from '../journal-entries'
import { journalEntryLead } from '../journal-entry-lead'
import {
	EntryDateTime,
	LEVELS,
	LEVEL_DOT,
	type LogEntryRow,
	VISIBILITY_ICON,
} from '../journal-entry-row'
import type { JournalMapTarget } from './journal-map-target'

const isLevel = (value: string | null) => LEVELS.find((level) => level === value) ?? null

// One entry on a phone: the hour, the level, the whole text on as many lines as
// it needs. Touching it shows what the desktop puts in a tooltip, and « Voir sur la carte » when
// its Moyen, POI or Zone is on the map.
export function PhoneJournalEntry({
	entry,
	locale,
	isLive,
	expanded,
	onToggle,
	mapTarget,
	onShowOnMap,
}: {
	entry: LogEntryRow
	locale: string
	isLive: boolean
	expanded: boolean
	onToggle: () => void
	mapTarget: JournalMapTarget | null
	onShowOnMap: (target: JournalMapTarget) => void
}) {
	const { t } = useTranslation()
	const level = isLevel(entry.level)
	const lead = journalEntryLead(entry)
	const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
		journalEntryTime(entry),
	)
	const VisibilityIcon = VISIBILITY_ICON[entry.visibility]

	return (
		<li data-entry-id={entry.id} className={cn('border-b', isLive && 'journal-entry-in')}>
			<button
				type="button"
				aria-expanded={expanded}
				onClick={onToggle}
				className="flex w-full items-start gap-3 px-4 py-3 text-left outline-none focus-visible:bg-muted active:bg-muted"
			>
				<span className="w-12 shrink-0 pt-0.5 text-sm tabular-nums text-muted-foreground">
					{time}
				</span>
				<span
					aria-label={level ? t(`workspace.journal.level.${level}`) : undefined}
					className={cn(
						'mt-2 size-2.5 shrink-0 rounded-full',
						level ? LEVEL_DOT[level] : 'bg-muted-foreground/40',
					)}
				/>
				<span className="min-w-0 flex-1 text-base break-words whitespace-pre-wrap">
					{lead.kind === 'person' && lead.boldName && (
						<span className="font-semibold">{lead.boldName} </span>
					)}
					{lead.text}
				</span>
			</button>
			{expanded && (
				<div className="flex flex-col gap-2 pr-4 pb-3 pl-[6.125rem] text-sm text-muted-foreground">
					<div className="flex flex-wrap gap-x-1.5">
						{entry.authorName && <span className="font-medium">{entry.authorName}</span>}
						<EntryDateTime entry={entry} locale={locale} />
						<span>· {t(`workspace.journal.kind.${entry.kind}`)}</span>
					</div>
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
						<span className="flex items-center gap-1">
							<VisibilityIcon className="size-3.5" />
							{t(`workspace.journal.visibility.${entry.visibility}`)}
						</span>
						{level && <span>{t(`workspace.journal.level.${level}`)}</span>}
						{entry.targetLabel && <span>{entry.targetLabel}</span>}
					</div>
					{mapTarget && (
						<Button
							variant="outline"
							className="h-11 self-start text-base"
							onClick={() => onShowOnMap(mapTarget)}
						>
							<MapPin />
							{t('workspace.journal.phone.showOnMap')}
						</Button>
					)}
				</div>
			)}
		</li>
	)
}
