import type { LogEntryEventCode } from '@faufil/domain'
import { Cog } from 'lucide-react'

import { PersonAvatar } from '@/components/person-avatar'

import type { LogEntryRow } from './journal-entry-row'

// The Journal entries a person wrote: by hand, or as a Message (one
// code per direction). Every other automatic entry keeps the gear.
const MESSAGE_CODES: ReadonlySet<string> = new Set<LogEntryEventCode>([
	'MESSAGE_SENT',
	'UPSTREAM_MESSAGE_SENT',
])

export type JournalEntryLead =
	| { kind: 'person'; name: string; image: string | null; boldName: string | null; text: string }
	| { kind: 'system'; text: string }
	| { kind: 'none'; text: string }

// What opens an entry's line. A Message entry's content starts with « Nom: »: the bold name
// replaces that start only when it is exactly the author's current name, so a renamed
// author's old entries read as stored. The content itself never changes (search, exports).
// An entry whose author is gone has no photo: the gear for an automatic one, nothing for
// one written by hand, as before.
export function journalEntryLead(
	entry: Pick<LogEntryRow, 'kind' | 'code' | 'content'> & {
		authorName: string | null
		authorImage: string | null
	},
): JournalEntryLead {
	const name = entry.authorName?.trim() ? entry.authorName : null
	const isMessage = entry.kind === 'system' && !!entry.code && MESSAGE_CODES.has(entry.code)
	if (!name || (entry.kind === 'system' && !isMessage)) {
		return { kind: entry.kind === 'system' ? 'system' : 'none', text: entry.content }
	}
	const person = { kind: 'person' as const, name, image: entry.authorImage ?? null }
	if (!isMessage) return { ...person, boldName: name, text: entry.content }
	const prefix = `${name}: `
	return entry.content.startsWith(prefix)
		? { ...person, boldName: name, text: entry.content.slice(prefix.length) }
		: { ...person, boldName: null, text: entry.content }
}

// What opens the line: the author's photo and bold name for an entry a person wrote
// (by hand or as a Message), the gear for any other automatic one. The photo is 22 px with a
// negative margin, so a line keeps the height that lets the Journal show many of them.
export function EntryLead({ entry, t }: { entry: LogEntryRow; t: (key: string) => string }) {
	const lead = journalEntryLead(entry)
	return (
		<>
			{lead.kind === 'person' && (
				<PersonAvatar name={lead.name} image={lead.image} size={22} className="-my-0.5" />
			)}
			{lead.kind === 'system' && (
				<Cog
					className="size-3 shrink-0 text-muted-foreground"
					aria-label={t('workspace.journal.kind.system')}
				/>
			)}
			<span className="min-w-0 flex-1 truncate text-sm text-foreground">
				{lead.kind === 'person' && lead.boldName ? (
					<>
						<span className="font-semibold">{lead.boldName}</span>
						{t('workspace.journal.authorSeparator')}
					</>
				) : null}
				<span>{lead.text}</span>
			</span>
		</>
	)
}
