import {
	type ClipboardEvent,
	type KeyboardEvent,
	type RefObject,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import {
	type MentionCandidate,
	type MentionTrigger,
	type MessageMention,
	followTextEdit,
	insertMention,
	mentionMatches,
	mentionTrigger,
	removeMentionBefore,
} from '@faufil/domain'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

import { useAssetLook } from './asset-look'
import type { AssetRow, TeamRow } from './dialogs'
import { mentionSegments } from './message-location-view'

// The composer's field, where `@` mentions a Moyen. A Moyen in Pause is listed
// too: a mention carries no position. The mentioned Moyen is not told.

// The Moyens the operator sees, with their Équipe.
export function useMentionCandidates(
	assets: readonly AssetRow[],
	teams: readonly TeamRow[],
): MentionCandidate[] {
	return useMemo(() => {
		const teamName = new Map(teams.map((team) => [team.id, team.name]))
		return assets.map((asset) => ({
			id: asset.id,
			name: asset.name,
			teamName: asset.teamId ? (teamName.get(asset.teamId) ?? null) : null,
		}))
	}, [assets, teams])
}

// The same box model as the field, so the names drawn underneath sit under its own letters.
const FIELD_TEXT = 'px-1 py-1.5 text-sm'

interface ComposerFieldProps {
	composerRef: RefObject<HTMLTextAreaElement | null>
	text: string
	mentions: readonly MessageMention[]
	candidates?: readonly MentionCandidate[] // Without it, `@` is ordinary text
	onChange: (text: string, mentions: MessageMention[]) => void
	onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
	onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void
	placeholder: string
	maxHeight: number
}

export function ComposerField(props: ComposerFieldProps) {
	const { composerRef, text, mentions } = props
	const list = useMentionList(props)
	const backdrop = useRef<HTMLDivElement>(null)
	const drawn = mentions.length > 0
	return (
		// The list is placed on the composer's card (its nearest positioned box), as wide as needed.
		<div className="min-w-0 flex-1">
			{list.open ? <MentionList list={list} /> : null}
			<div className="relative">
				{drawn ? <MentionBackdrop ref={backdrop} text={text} mentions={mentions} /> : null}
				<Textarea
					ref={composerRef}
					value={text}
					onChange={(event) => list.change(event.target.value, event.target.selectionEnd)}
					onSelect={(event) => list.moveCaret(event.currentTarget.selectionEnd)}
					onBlur={() => list.moveCaret(null)}
					onKeyDown={list.keyDown}
					onPaste={props.onPaste}
					onScroll={(event) => {
						if (backdrop.current) backdrop.current.scrollTop = event.currentTarget.scrollTop
					}}
					placeholder={props.placeholder}
					rows={1}
					{...list.comboboxProps}
					className={cn(
						FIELD_TEXT,
						'relative min-h-8 w-full resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent',
						drawn && 'text-transparent caret-foreground',
					)}
					style={{ maxHeight: props.maxHeight }}
				/>
			</div>
		</div>
	)
}

type MentionListState = ReturnType<typeof useMentionList>

function useMentionList(props: ComposerFieldProps) {
	const { composerRef, text, mentions, candidates, onChange } = props
	const { i18n } = useTranslation()
	const listId = useId()
	const [caret, setCaret] = useState<number | null>(null)
	const [dismissedAt, setDismissedAt] = useState<number | null>(null)
	const [active, setActive] = useState(0)
	const nextCaret = useRef<number | null>(null)

	useLayoutEffect(() => {
		const at = nextCaret.current
		if (at === null || !composerRef.current) return
		nextCaret.current = null
		composerRef.current.setSelectionRange(at, at)
		setCaret(at)
	})

	const trigger = candidates && caret !== null ? mentionTrigger(text, caret, mentions) : null
	const live = trigger && trigger.start !== dismissedAt ? trigger : null
	const matches = live && candidates ? mentionMatches(candidates, live.query, i18n.language) : []
	const open = matches.length > 0
	const activeIndex = Math.min(active, matches.length - 1)
	const optionId = (index: number) => `${listId}-${index}`

	function write(next: { text: string; mentions: MessageMention[]; caret: number }) {
		nextCaret.current = next.caret
		onChange(next.text, next.mentions)
	}
	function choose(candidate: MentionCandidate, from: MentionTrigger, at: number) {
		write(insertMention(text, mentions, from, at, candidate))
	}

	function change(value: string, at: number) {
		setCaret(at)
		setActive(0)
		const followed = followTextEdit(text, value, mentions, at)
		if (!mentionTrigger(value, at, followed)) setDismissedAt(null)
		onChange(value, followed)
	}

	function listKey(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
		if (!open || !live || caret === null) return false
		const count = matches.length
		if (event.key === 'ArrowDown') setActive((activeIndex + 1) % count)
		else if (event.key === 'ArrowUp') setActive((activeIndex - 1 + count) % count)
		else if (event.key === 'Enter' && !event.shiftKey) choose(matches[activeIndex], live, caret)
		else if (event.key === 'Escape') setDismissedAt(live.start)
		else return false
		return true
	}

	function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (listKey(event)) {
			event.preventDefault()
			event.stopPropagation()
			return
		}
		const { selectionStart, selectionEnd } = event.currentTarget
		const removed =
			event.key === 'Backspace' && selectionStart === selectionEnd
				? removeMentionBefore(text, mentions, selectionEnd)
				: null
		if (removed) {
			event.preventDefault()
			write(removed)
			return
		}
		props.onKeyDown(event)
	}

	const comboboxProps = candidates
		? {
				role: 'combobox',
				'aria-expanded': open,
				'aria-controls': listId,
				'aria-autocomplete': 'list' as const,
				'aria-activedescendant': open ? optionId(activeIndex) : undefined,
			}
		: {}

	return {
		open,
		listId,
		optionId,
		matches,
		activeIndex,
		comboboxProps,
		change,
		keyDown,
		moveCaret: setCaret,
		pick: (candidate: MentionCandidate) => live && caret !== null && choose(candidate, live, caret),
	}
}

function MentionList({ list }: { list: MentionListState }) {
	const { t } = useTranslation()
	return (
		<div
			id={list.listId}
			// biome-ignore lint/a11y/useSemanticElements: an ARIA combobox listbox popup (rich options) is not a native <select>.
			role="listbox"
			tabIndex={-1}
			aria-label={t('workspace.messages.mentionList')}
			className="absolute bottom-full left-0 z-50 mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-md"
		>
			{list.matches.map((candidate, index) => (
				<MentionOption
					key={candidate.id}
					id={list.optionId(index)}
					candidate={candidate}
					active={index === list.activeIndex}
					onPick={() => list.pick(candidate)}
				/>
			))}
		</div>
	)
}

// A Moyen's icon in its status colour, its name, its Équipe.
function MentionOption({
	id,
	candidate,
	active,
	onPick,
}: {
	id: string
	candidate: MentionCandidate
	active: boolean
	onPick: () => void
}) {
	const look = useAssetLook(candidate.id)
	const Icon = look?.Icon ?? ICON_COMPONENTS.Truck
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: the field's own keys choose, the option never has the focus
		<div
			id={id}
			// biome-ignore lint/a11y/useSemanticElements: an ARIA listbox option with rich content is not a native <option>.
			role="option"
			tabIndex={-1}
			aria-selected={active}
			// The field keeps the focus, so the caret stays where the name goes.
			onMouseDown={(event) => event.preventDefault()}
			onClick={onPick}
			className={cn(
				'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm',
				active ? 'bg-primary/15' : 'hover:bg-muted',
			)}
		>
			<Icon
				className="size-4 shrink-0 text-muted-foreground"
				style={look?.color ? { color: look.color } : undefined}
				aria-hidden
			/>
			<span className="min-w-0 flex-1 truncate font-semibold">{candidate.name}</span>
			{candidate.teamName ? (
				<span className="shrink-0 truncate text-muted-foreground">{candidate.teamName}</span>
			) : null}
		</div>
	)
}

// The field's text drawn underneath it, each mention as a pill. The field's own letters are
// transparent then; its caret, selection and copy stay those of a plain field.
function MentionBackdrop({
	ref,
	text,
	mentions,
}: {
	ref: RefObject<HTMLDivElement | null>
	text: string
	mentions: readonly MessageMention[]
}) {
	return (
		<div
			ref={ref}
			aria-hidden
			data-mention-backdrop
			className={cn(
				FIELD_TEXT,
				'pointer-events-none absolute inset-0 overflow-hidden break-words whitespace-pre-wrap',
			)}
		>
			{mentionSegments(text, mentions).map((segment, index) =>
				segment.assetId ? (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
						key={index}
						className="-mx-0.5 rounded-md bg-primary/15 box-decoration-clone px-0.5 text-primary"
					>
						{segment.text}
					</span>
				) : (
					// biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
					<span key={index}>{segment.text}</span>
				),
			)}
			{/* A last line break still takes a line in the field. */}
			{text.endsWith('\n') ? '\u200b' : null}
		</div>
	)
}
