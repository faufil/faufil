import type { LogEntryLevel } from '@faufil/domain'
import { isWrittenAtShown } from '@faufil/domain'
import { AlertTriangle, Globe, Lock, Users } from 'lucide-react'
import { useState } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { journalEntryTime } from './journal-entries'
import { EntryLead } from './journal-entry-lead'
import { WrittenAndReceived } from './message-written-at'

export type LogEntryRow = RouterOutputs['logEntry']['list'][number]

// Icon per visibility, text via `t(\`workspace.journal.visibility.${...}\`)` at
// each call site — same enum-key-interpolation convention as
// operation-role-badge.tsx/operation-meta.tsx, not a hand-written ternary.
export const VISIBILITY_ICON = { ORGANIZATION: Lock, OPERATION: Users, PUBLIC: Globe } as const

export const LEVELS: readonly LogEntryLevel[] = ['1', '2', '3', '4', '5']

// The rail dot always carries the cran's colour (see `LEVEL_BADGE`).
export const LEVEL_DOT: Record<LogEntryLevel, string> = {
	'1': 'bg-blue-500',
	'2': 'bg-green-500',
	'3': 'bg-amber-500',
	'4': 'bg-orange-500',
	'5': 'bg-red-600',
}
const LEVEL_ACCENT: Partial<Record<LogEntryLevel, string>> = {
	'4': 'border-l-2 border-l-orange-500',
	'5': 'border-l-2 border-l-red-600',
}

function isLevel(value: string | null): value is LogEntryLevel {
	return value != null && (LEVELS as readonly string[]).includes(value)
}

// The tooltip's time: both times, one per line, when the entry happened
// (a late Message's writing) at least 2 minutes before it was recorded.
export function EntryDateTime({ entry, locale }: { entry: LogEntryRow; locale: string }) {
	if (entry.occurredAt && isWrittenAtShown(entry.createdAt, entry.occurredAt)) {
		return <WrittenAndReceived receivedAt={entry.createdAt} writtenAt={entry.occurredAt} />
	}
	return <span>{journalEntryTime(entry).toLocaleString(locale)}</span>
}

// The time of an entry's line, in the app's language like every other clock.
export function formatJournalTime(date: Date, language: string): string {
	return new Intl.DateTimeFormat(language, {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	}).format(date)
}

// One line per entry, no card. Detail (full content, author, full date/time,
// visibility, target, level) opens on hover, keyboard focus, or click — a controlled
// `Tooltip` (radix-ui, already wired for hover + focus) whose `open` state a click also
// toggles, since a touchscreen (the App PC on a tablet) has no hover at all.
export function JournalEntryRow({
	entry,
	locale,
	isLive,
	t,
}: {
	entry: LogEntryRow
	locale: string
	isLive: boolean
	t: (key: string, options?: Record<string, unknown>) => string
}) {
	const [open, setOpen] = useState(false)
	const VisibilityIcon = VISIBILITY_ICON[entry.visibility]
	const level = isLevel(entry.level) ? entry.level : null
	// Shown at the time it happened, the order the list follows.
	const time = formatJournalTime(journalEntryTime(entry), locale)

	return (
		<Tooltip open={open} onOpenChange={setOpen}>
			<TooltipTrigger asChild>
				<button
					type="button"
					// Click always *opens* rather than toggling: a touchscreen tap
					// (the App PC on a tablet) has no hover to fight, but a mouse click on an
					// already-hover-open row must not flip it closed underneath the pointer.
					// `TooltipTrigger`'s own `onPointerDown`/`onClick` unconditionally call
					// `context.onClose()` whenever it thinks the tooltip is already open — both
					// wired through `@radix-ui/primitive`'s `composeEventHandlers`, which skips
					// its *second* handler once the event is `defaultPrevented`. So once we
					// already know we're open (our own `open` state, mirrored from Radix's),
					// `preventDefault()` on both events silences Radix's own close and leaves our
					// `setOpen(true)` as the only thing that runs; when closed, nothing is
					// prevented and the default (Radix-driven) open-on-click still applies.
					// Radix's own outside-click/blur/Escape handling is untouched and still closes it.
					onPointerDown={(event) => {
						if (open) event.preventDefault()
					}}
					onClick={(event) => {
						if (open) event.preventDefault()
						setOpen(true)
					}}
					className={cn(
						'flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50',
						level && LEVEL_ACCENT[level],
						isLive && 'journal-entry-in',
					)}
				>
					<span
						className={cn(
							'size-2 shrink-0 rounded-full',
							level ? LEVEL_DOT[level] : 'bg-muted-foreground/40',
						)}
					/>
					<span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
						{time}
					</span>
					<EntryLead entry={entry} t={t} />
				</button>
			</TooltipTrigger>
			<TooltipContent side="right" align="start" className="max-w-xs text-left whitespace-normal">
				<div className="flex flex-col gap-1.5">
					<div className="flex flex-wrap items-center gap-1.5 text-xs opacity-90">
						<span className="font-medium">{entry.authorName}</span>
						<span>·</span>
						<EntryDateTime entry={entry} locale={locale} />
						<span>·</span>
						<span>{t(`workspace.journal.kind.${entry.kind}`)}</span>
					</div>
					<p className="whitespace-pre-wrap text-sm">{entry.content}</p>
					<div className="flex flex-wrap items-center gap-2 text-[0.7rem] opacity-90">
						<span className="flex items-center gap-1">
							<VisibilityIcon className="size-3" />
							{t(`workspace.journal.visibility.${entry.visibility}`)}
						</span>
						{level && (
							<span className="flex items-center gap-1">
								{(level === '4' || level === '5') && <AlertTriangle className="size-3" />}
								{t('workspace.journal.levelLabel')}: {t(`workspace.journal.level.${level}`)}
							</span>
						)}
						{entry.targetLabel && <span>{entry.targetLabel}</span>}
					</div>
				</div>
			</TooltipContent>
		</Tooltip>
	)
}
